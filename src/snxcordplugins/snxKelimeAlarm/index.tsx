/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SnxKelimeAlarm — belirledigin kelimeler (veya adin/mention) herhangi bir kanalda
 * yazilinca sana bildirim gelir; bildirime tiklayinca o mesaja ziplar.
 */

import { showNotification } from "@api/Notifications";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, GuildStore, NavigationRouter, Toasts, UserStore } from "@webpack/common";

const settings = definePluginSettings({
    words: {
        type: OptionType.STRING,
        description: "Virgulle ayrilmis kelimeler (bunlar yazilinca bildirim gelir)",
        default: ""
    },
    alsoMentions: {
        type: OptionType.BOOLEAN,
        description: "Sana mention/cevap gelince de uyar",
        default: true
    },
    ignoreBots: {
        type: OptionType.BOOLEAN,
        description: "Botlari yoksay",
        default: false
    }
});

function keywords(): string[] {
    return (settings.store.words || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
}

export default definePlugin({
    name: "KelimeAlarm",
    description: "Belirledigin kelimeler (veya adin/mention) herhangi bir kanalda yazilinca bildirim gelir, tiklayinca mesaja ziplar. Ayarlardan kelimeleri gir.",
    authors: [{ name: "North", id: 376097269797093377n }],
    tags: ["Notifications", "Utility"],
    settings,

    flux: {
        MESSAGE_CREATE({ message }: any) {
            try {
                if (!message || !message.content) return;
                const me = UserStore.getCurrentUser();
                if (!me || message.author?.id === me.id) return;
                if (settings.store.ignoreBots && message.author?.bot) return;

                const content = String(message.content);
                const lc = content.toLowerCase();

                const hit = keywords().find(w => lc.includes(w));

                let mentioned = false;
                if (!hit && settings.store.alsoMentions) {
                    if (Array.isArray(message.mentions) && message.mentions.some((u: any) => u?.id === me.id)) mentioned = true;
                    const uname = me.username?.toLowerCase?.();
                    if (!mentioned && uname && lc.includes(uname)) mentioned = true;
                }
                if (!hit && !mentioned) return;

                const ch = ChannelStore.getChannel?.(message.channel_id);
                const gName = ch?.guild_id ? (GuildStore.getGuild?.(ch.guild_id)?.name ?? "") : "DM";
                const chName = ch?.name ? "#" + ch.name : "DM";
                const author = message.author?.global_name || message.author?.username || "biri";
                const title = hit ? `🔔 "${hit}" gecti` : "🔔 Senden bahsedildi";
                const body = `${author} • ${gName} ${chName}\n${content.slice(0, 140)}`;

                const jump = () => {
                    try { NavigationRouter?.transitionTo?.(`/channels/${ch?.guild_id ?? "@me"}/${message.channel_id}/${message.id}`); } catch { /* yok say */ }
                };

                let shown = false;
                try { if (showNotification) { showNotification({ title, body, onClick: jump }); shown = true; } } catch { /* yok say */ }
                if (!shown) Toasts.show({ message: `${title}: ${author}`, id: Toasts.genId(), type: Toasts.Type.MESSAGE });
            } catch { /* yok say */ }
        }
    }
});
