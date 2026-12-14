/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * AntiDisconnect — sesli kanaldan ATILDIGINDA (kick) aninda geri baglanir.
 * - HERKESE ACIK: kimde aciksa onun KENDI hesabi icin calisir.
 * - Elle ayrilmayi, oda degistirmeyi, kapat/hang-up butonunu ENGELLEMEZ.
 *   Kullanicinin kendi istegini VOICE_CHANNEL_SELECT flux olayindan yakalar;
 *   hangi butondan/tustan yapilirsa yapilsin dogru calisir.
 * - Sadece BASKASI seni atinca (kick) geri baglanir; kac kere atilirsan atil devam eder.
 */

import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { VoiceState } from "@vencord/discord-types";
import { findByPropsLazy } from "@webpack";
import { SelectedChannelStore, Toasts, UserStore } from "@webpack/common";

const logger = new Logger("AntiDisconnect");

const VoiceActions: any = findByPropsLazy("selectVoiceChannel");

let myLastChannelId: string | null = null;
let lastUserIntent = 0;          // kullanicinin KENDI ses islemi (giris/gecis/cikis) zamani
let userLeftIntentionally = false; // elle ayrildi/kapat butonuna basti mi
let lastRejoinAt = 0;            // ayni atilmanin cift olayini saymamak icin
let rejoinTimes: number[] = [];  // hiz siniri penceresi
let throttleScheduled = false;   // mola zamanlayicisi acik mi
let selfRejoining = false;       // su an BIZ geri mi baglaniyoruz (kendi islemimizi saymamak icin)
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
        Toasts.show({ message: "AntiDisconnect: " + msg, id: Toasts.genId(), type });
    } catch { /* yok say */ }
}

function myId(): string | null {
    try { return UserStore.getCurrentUser()?.id ?? null; } catch { return null; }
}

function currentVoiceChannel(): string | null {
    try { return SelectedChannelStore.getVoiceChannelId?.() ?? null; } catch { return null; }
}

// Kullanicinin KENDI ses secimi (giris/gecis/cikis). Kendi geri-baglanmamiz sayilmaz.
function markUserSelect(channelId: string | null) {
    if (selfRejoining) return; // bizim geri baglanmamizdan gelen olayi sayma
    lastUserIntent = Date.now();
    if (channelId) {
        myLastChannelId = channelId;   // giris / gecis -> yeni kanali takip et
        userLeftIntentionally = false;
    } else {
        myLastChannelId = null;        // elle cikis / kapat butonu
        userLeftIntentionally = true;
    }
}

function doRejoin(target: string) {
    selfRejoining = true;
    try {
        // orijinal (hook'suz) fonksiyonu kullan
        (origSelect ?? VoiceActions.selectVoiceChannel).call(VoiceActions, target);
    } catch (e) {
        logger.error("geri baglanamadi", e);
        if (settings.store.debug) toast("geri baglanma HATASI", Toasts.Type.FAILURE);
    } finally {
        // bu islemden dogan VOICE_CHANNEL_SELECT olaylari gelene kadar bastirmayi acik tut
        setTimeout(() => { selfRejoining = false; }, 600);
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
                if (!userLeftIntentionally && myLastChannelId === target && currentVoiceChannel() !== target) {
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
        if (!userLeftIntentionally && myLastChannelId === target && currentVoiceChannel() !== target) {
            if (settings.store.debug) toast("tekrar deneniyor", Toasts.Type.MESSAGE);
            doRejoin(target);
        }
    }, 1600);
}

export default definePlugin({
    name: "AntiDisconnect",
    description: "Herkese acik: biri seni sesten atinca (kick) kac kere atilirsan atil aninda geri baglanir. Elle ayrilmayi, oda degistirmeyi ve kapat butonunu ENGELLEMEZ.",
    authors: [{ name: "North", id: 376097269797093377n }],
    tags: ["Voice", "Utility"],
    settings,

    start() {
        myLastChannelId = currentVoiceChannel();
        userLeftIntentionally = false;
        rejoinTimes = [];
        throttleScheduled = false;
        selfRejoining = false;
        // Ek guvenlik: selectVoiceChannel'i de izle (flux yakalamazsa yedek)
        try {
            const mod = VoiceActions;
            if (mod && !mod.__snxADHook) {
                origSelect = mod.selectVoiceChannel;
                mod.selectVoiceChannel = function (id: any) {
                    markUserSelect(id ?? null);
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
        userLeftIntentionally = false;
        rejoinTimes = [];
        throttleScheduled = false;
        selfRejoining = false;
    },

    flux: {
        // Kullanici bir kanala girdi / gecti / ayrildi (kapat butonu dahil) -> KENDI istegi
        VOICE_CHANNEL_SELECT({ channelId }: { channelId: string | null; }) {
            try {
                markUserSelect(channelId ?? null);
                if (settings.store.debug) {
                    toast(channelId ? "sen sectin: " + channelId : "sen ayrildin", Toasts.Type.MESSAGE);
                }
            } catch (e) {
                logger.error("select flux hatasi", e);
            }
        },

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
                        userLeftIntentionally = false;
                        continue;
                    }

                    // sesten dustum

                    // elle ayrildiysam / kapat butonuna bastiysam -> dokunma
                    if (userLeftIntentionally) {
                        if (settings.store.debug) toast("elle ayrildin, atlandi", Toasts.Type.MESSAGE);
                        continue;
                    }

                    if (!myLastChannelId) continue;

                    // yedek: son 1.5sn icinde kendi islemin varsa -> dokunma
                    if (Date.now() - lastUserIntent < 1500) {
                        if (settings.store.debug) toast("kendi islemin, atlandi", Toasts.Type.MESSAGE);
                        continue;
                    }

                    // ayni atilmanin ikinci olayi mi? (debounce)
                    if (Date.now() - lastRejoinAt < 300) continue;

                    // => KICK: geri baglan
                    attemptRejoin(myLastChannelId);
                }
            } catch (e) {
                logger.error("flux hatasi", e);
            }
        }
    }
});
