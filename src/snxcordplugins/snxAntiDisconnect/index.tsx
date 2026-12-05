/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SnxAntiDisconnect — sesli kanaldan atildiginda (disconnect) aninda geri baglanir.
 * - HERKESE ACIK: kimde aciksa onun KENDI hesabi icin calisir.
 * - Elle ayrilmayi VE oda degistirmeyi engellemez: sen bir kanala tiklarsan
 *   (giris/gecis/cikis) bu senin istegin sayilir, geri cekilmezsin.
 * - Sadece BASKASI seni atinca geri baglanir; kac kere atilirsan atil devam eder.
 */

import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { VoiceState } from "@vencord/discord-types";
import { findByPropsLazy } from "@webpack";
import { SelectedChannelStore, Toasts, UserStore } from "@webpack/common";

const logger = new Logger("SnxAntiDisconnect");

const VoiceActions: any = findByPropsLazy("selectVoiceChannel");

let myLastChannelId: string | null = null;
let lastLocalAction = 0;        // kullanicinin KENDI ses islemi (giris/gecis/cikis) zamani
let lastRejoinAt = 0;           // ayni atilmanin cift olayini saymamak icin
let rejoinTimes: number[] = []; // hiz siniri penceresi
let throttleScheduled = false;  // mola zamanlayicisi acik mi
let origSelect: any = null;
let hooked = false;

const settings = definePluginSettings({
    maxRejoins: {
        type: OptionType.NUMBER,
        description: "10 saniyede en fazla kac kez geri baglansin (0 = SINIRSIZ). Limite deger ise durmaz, kisa mola verip devam eder.",
        default: 25
    },
    notify: {
        type: OptionType.BOOLEAN,
        description: "Atildiginda bildirim goster",
        default: true
    },
    debug: {
        type: OptionType.BOOLEAN,
        description: "Hata ayiklama bildirimleri (adim adim gosterir)",
        default: false
    }
});

function toast(msg: string, type: number) {
    try {
        Toasts.show({ message: "SnxAD: " + msg, id: Toasts.genId(), type });
    } catch { /* yok say */ }
}

function myId(): string | null {
    try { return UserStore.getCurrentUser()?.id ?? null; } catch { return null; }
}

function currentVoiceChannel(): string | null {
    try { return SelectedChannelStore.getVoiceChannelId?.() ?? null; } catch { return null; }
}

function doRejoin(target: string) {
    try {
        // orijinal (hook'suz) fonksiyonu kullan ki 'elle islem' bayragi tetiklenmesin
        (origSelect ?? VoiceActions.selectVoiceChannel).call(VoiceActions, target);
    } catch (e) {
        logger.error("geri baglanamadi", e);
        if (settings.store.debug) toast("geri baglanma HATASI", Toasts.Type.FAILURE);
    }
}

function attemptRejoin(target: string) {
    const cap = settings.store.maxRejoins ?? 25;    // 0 = sinirsiz
    const now = Date.now();
    rejoinTimes = rejoinTimes.filter(t => now - t < 10000);

    if (cap > 0 && rejoinTimes.length >= cap) {
        // KALICI DURMA YOK: kanali unutma, kisa mola verip tekrar dene
        if (settings.store.notify) toast("cok hizli atiliyorsun, kisa mola...", Toasts.Type.FAILURE);
        if (!throttleScheduled) {
            throttleScheduled = true;
            setTimeout(() => {
                throttleScheduled = false;
                if (myLastChannelId === target && currentVoiceChannel() !== target) {
                    attemptRejoin(target);
                }
            }, 2500);
        }
        return;
    }

    rejoinTimes.push(now);
    lastRejoinAt = now;
    if (settings.store.notify) toast("atildin, geri donuluyor...", Toasts.Type.MESSAGE);

    setTimeout(() => doRejoin(target), 350);
    // dogrula, hala disardaysam 1 kez daha dene
    setTimeout(() => {
        if (myLastChannelId === target && currentVoiceChannel() !== target) {
            if (settings.store.debug) toast("tekrar deneniyor", Toasts.Type.MESSAGE);
            doRejoin(target);
        }
    }, 1600);
}

export default definePlugin({
    name: "AntiDisconnect",
    description: "Herkese acik: biri seni sesten atinca kac kere atilirsan atil aninda geri baglanir (kendi hesabin icin calisir). Elle ayrilmayi ve oda degistirmeyi engellemez.",
    authors: [{ name: "North", id: 376097269797093377n }],
    tags: ["Voice", "Utility"],
    settings,

    start() {
        myLastChannelId = currentVoiceChannel();
        rejoinTimes = [];
        throttleScheduled = false;
        try {
            const mod = VoiceActions;
            if (mod && !mod.__snxADHook) {
                origSelect = mod.selectVoiceChannel;
                mod.selectVoiceChannel = function (id: any) {
                    // HER ses islemi (giris/gecis/cikis) = benim istegim
                    lastLocalAction = Date.now();
                    return origSelect.apply(this, arguments as any);
                };
                mod.__snxADHook = true;
                hooked = true;
            }
        } catch (e) {
            logger.error("hook hatasi", e);
        }
    },

    stop() {
        try {
            const mod = VoiceActions;
            if (hooked && mod && mod.__snxADHook && origSelect) {
                mod.selectVoiceChannel = origSelect;
                delete mod.__snxADHook;
            }
        } catch { /* yok say */ }
        hooked = false;
        origSelect = null;
        myLastChannelId = null;
        rejoinTimes = [];
        throttleScheduled = false;
    },

    flux: {
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: VoiceState[]; }) {
            try {
                const me = myId();
                if (!me) return;

                for (const vs of voiceStates) {
                    if (vs.userId !== me) continue;

                    const ch = vs.channelId ?? null;

                    // hala bir kanaldayim -> takip et
                    if (ch) {
                        myLastChannelId = ch;
                        continue;
                    }

                    // sesten dustum
                    if (!myLastChannelId) continue;

                    // kendim mi yaptim? (giris/gecis/cikis son 1 sn icinde)
                    if (Date.now() - lastLocalAction < 1000) {
                        if (settings.store.debug) toast("kendi islemin, atlandi", Toasts.Type.MESSAGE);
                        myLastChannelId = null;
                        continue;
                    }

                    // ayni atilmanin ikinci olayi mi? (debounce)
                    if (Date.now() - lastRejoinAt < 300) continue;

                    attemptRejoin(myLastChannelId);
                }
            } catch (e) {
                logger.error("flux hatasi", e);
            }
        }
    }
});
