/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SnxKoruma — sana sunucu-mute / sunucu-deafen / timeout atilinca aninda uyarir.
 * Not: Discord kimin yaptigini her zaman sezdirmez; bu yuzden "kim" bilgisi garanti degil.
 */

import { showNotification } from "@api/Notifications";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { Toasts, UserStore } from "@webpack/common";

const settings = definePluginSettings({
    muteAlert: { type: OptionType.BOOLEAN, description: "Sunucu-mute atilinca uyar", default: true },
    deafAlert: { type: OptionType.BOOLEAN, description: "Sunucu-deafen atilinca uyar", default: true },
    timeoutAlert: { type: OptionType.BOOLEAN, description: "Timeout atilinca uyar", default: true }
});

let lastMute = false;
let lastDeaf = false;
let lastTimeout = "";

function alertUser(title: string, body: string) {
    try { if (showNotification) { showNotification({ title, body }); return; } } catch { /* yok say */ }
    try { Toasts.show({ message: `${title} ${body}`, id: Toasts.genId(), type: Toasts.Type.FAILURE }); } catch { /* yok say */ }
}

export default definePlugin({
    name: "Koruma",
    description: "Sana sunucu-mute / deafen / timeout atilinca aninda uyarir. (Kimin yaptigini Discord her zaman sezdirmez.)",
    authors: [{ name: "North", id: 376097269797093377n }],
    tags: ["Voice", "Notifications", "Utility"],
    settings,

    flux: {
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: any[]; }) {
            try {
                const me = UserStore.getCurrentUser()?.id;
                if (!me) return;
                for (const vs of voiceStates) {
                    if (vs.userId !== me) continue;
                    if (settings.store.muteAlert && vs.mute && !lastMute) alertUser("🔇 Sana sunucu-mute atildi", "Birisi seni susturdu.");
                    if (settings.store.deafAlert && vs.deaf && !lastDeaf) alertUser("🎧 Sana sunucu-deafen atildi", "Birisi seni sagirlastirdi.");
                    lastMute = !!vs.mute;
                    lastDeaf = !!vs.deaf;
                }
            } catch { /* yok say */ }
        },
        GUILD_MEMBER_UPDATE(e: any) {
            try {
                const me = UserStore.getCurrentUser()?.id;
                if (!me) return;
                const uid = e?.user?.id ?? e?.userId;
                if (uid !== me) return;
                const until = e?.communication_disabled_until ?? e?.communicationDisabledUntil;
                if (settings.store.timeoutAlert && until && until !== lastTimeout) {
                    const t = new Date(until);
                    if (t.getTime() > Date.now()) {
                        alertUser("⏱️ Sana timeout atildi", "Bitis: " + t.toLocaleString());
                        lastTimeout = until;
                    }
                }
                if (!until) lastTimeout = "";
            } catch { /* yok say */ }
        }
    }
});
