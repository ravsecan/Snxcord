/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SnxSunucuStat — bulundugun sunucunun istatistiklerini gosterir (uye, boost, kanal, rol, kurulus).
 * Yazi kutusunun yaninda 📊 ikonu (sadece sunucularda).
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import definePlugin from "@utils/types";
import { findStoreLazy } from "@webpack";
import { GuildStore, Modal, openModal, Toasts, UserStore } from "@webpack/common";

const SelectedGuildStore: any = findStoreLazy("SelectedGuildStore");
const GuildChannelStore: any = findStoreLazy("GuildChannelStore");
const GuildRoleStore: any = findStoreLazy("GuildRoleStore");

function createdDate(id: string): string {
    try { return new Date(Number((BigInt(id) >> 22n) + 1420070400000n)).toLocaleDateString(); } catch { return "?"; }
}
function channelCounts(g: string): { text: number; voice: number; } {
    try {
        const ch = GuildChannelStore.getChannels?.(g);
        const text = (ch?.SELECTABLE?.length ?? 0);
        const voice = (ch?.VOCAL?.length ?? 0);
        return { text, voice };
    } catch { return { text: 0, voice: 0 }; }
}
function roleCount(g: string): number {
    try {
        const r = GuildRoleStore?.getRoles?.(g) ?? GuildStore.getGuild?.(g)?.roles ?? {};
        return Object.keys(r).length;
    } catch { return 0; }
}

const TIERS = ["Yok", "Seviye 1", "Seviye 2", "Seviye 3"];

function StatRow({ icon, label, value }: { icon: string; label: string; value: any; }) {
    return (
        <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "9px 12px", background: "#1e1f22", border: "1px solid #2b2d31", borderRadius: "9px" }}>
            <span style={{ fontSize: "17px" }}>{icon}</span>
            <span style={{ flex: 1, opacity: .75, fontSize: "13px" }}>{label}</span>
            <span style={{ fontWeight: 800, fontSize: "14px" }}>{value}</span>
        </div>
    );
}

function StatModal({ rootProps, guildId }: { rootProps: any; guildId: string; }) {
    const guild: any = (() => { try { return GuildStore.getGuild?.(guildId); } catch { return null; } })();
    const cc = channelCounts(guildId);
    const members = guild?.memberCount ?? "?";
    const boosts = guild?.premiumSubscriberCount ?? 0;
    const tier = TIERS[guild?.premiumTier ?? 0] ?? "?";
    const owner = guild?.ownerId ? (UserStore.getUser?.(guild.ownerId)?.username ?? guild.ownerId) : "?";

    return (
        <Modal {...rootProps} title={"📊 " + (guild?.name ?? "Sunucu")}>
            <div style={{ padding: "16px", color: "#dbdee1", minWidth: "360px", fontSize: "14px", display: "flex", flexDirection: "column", gap: "8px" }}>
                <StatRow icon="👥" label="Uye sayisi" value={members} />
                <StatRow icon="🚀" label="Boost" value={`${boosts} (${tier})`} />
                <StatRow icon="💬" label="Yazi kanali" value={cc.text} />
                <StatRow icon="🔊" label="Ses kanali" value={cc.voice} />
                <StatRow icon="🎭" label="Rol sayisi" value={roleCount(guildId)} />
                <StatRow icon="👑" label="Sahip" value={owner} />
                <StatRow icon="📅" label="Kurulus" value={createdDate(guildId)} />
                <div style={{ textAlign: "right", marginTop: "8px" }}>
                    <button onClick={rootProps.onClose} style={{ background: "#4e5058", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 16px", cursor: "pointer", fontWeight: 700 }}>Kapat</button>
                </div>
            </div>
        </Modal>
    );
}

const StatIcon = ({ height = 20, width = 20, color, className }: any) => (
    <svg viewBox="0 0 24 24" height={height} width={width} className={className}>
        <path fill={color ?? "currentColor"} d="M4 13h4v8H4v-8zm6-8h4v16h-4V5zm6 5h4v11h-4V10z" />
    </svg>
);
const StatIconComponent: any = ({ height = 20, width = 20, className }: any) => <StatIcon height={height} width={width} className={className} />;

const StatBtn: ChatBarButtonFactory = ({ channel, isMainChat }) => {
    if (!isMainChat) return null;
    const g = channel?.guild_id ?? (() => { try { return SelectedGuildStore.getGuildId?.(); } catch { return null; } })();
    if (!g) return null;
    const open = () => {
        const gid = channel?.guild_id ?? SelectedGuildStore.getGuildId?.();
        if (!gid) { Toasts.show({ message: "Sunucu bulunamadi", id: Toasts.genId(), type: Toasts.Type.FAILURE }); return; }
        openModal(props => <StatModal rootProps={props} guildId={gid} />);
    };
    return (
        <ChatBarButton tooltip="Sunucu Istatistikleri" onClick={open} buttonProps={{ "aria-haspopup": "dialog" }}>
            <StatIcon />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "SunucuStat",
    description: "Bulundugun sunucunun istatistikleri: uye, boost/seviye, yazi/ses kanali, rol sayisi, sahip, kurulus tarihi. Yazi kutusundaki 📊 ikonu (sadece sunucularda).",
    authors: [{ name: "North", id: 376097269797093377n }],
    dependencies: ["ChatInputButtonAPI"],
    tags: ["Utility"],
    chatBarButton: { icon: StatIconComponent, render: StatBtn }
});
