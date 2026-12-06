/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SunucuStat — bulundugun sunucunun istatistikleri (sik GUI).
 * Yazi kutusunun yaninda 📊 ikonu (sadece sunucularda).
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import definePlugin from "@utils/types";
import { findStoreLazy } from "@webpack";
import { GuildRoleStore, GuildStore, Menu, Modal, openModal, Toasts, UserStore } from "@webpack/common";

const SelectedGuildStore: any = findStoreLazy("SelectedGuildStore");
const GuildChannelStore: any = findStoreLazy("GuildChannelStore");
const GuildMemberCountStore: any = findStoreLazy("GuildMemberCountStore");

// ── veri ────────────────────────────────────────────────────────────────────
function guild(g: string): any { try { return GuildStore.getGuild?.(g); } catch { return null; } }

function createdDate(id: string): string {
    try { return new Date(Number((BigInt(id) >> 22n) + 1420070400000n)).toLocaleDateString(); } catch { return "?"; }
}
function fmt(n: number | null): string { return (typeof n === "number") ? n.toLocaleString() : "?"; }

function memberCount(g: string): number | null {
    try { const c = GuildMemberCountStore?.getMemberCount?.(g); if (typeof c === "number") return c; } catch { /* */ }
    try { const c = guild(g)?.memberCount; if (typeof c === "number") return c; } catch { /* */ }
    return null;
}
function onlineCount(g: string): number | null {
    try { const o = GuildMemberCountStore?.getOnlineCount?.(g); if (typeof o === "number") return o; } catch { /* */ }
    return null;
}
function channelCounts(g: string): { text: number; voice: number; } {
    try {
        const ch = GuildChannelStore.getChannels?.(g);
        return { text: ch?.SELECTABLE?.length ?? 0, voice: ch?.VOCAL?.length ?? 0 };
    } catch { return { text: 0, voice: 0 }; }
}
function roleCount(g: string): number {
    try {
        const roles = (GuildRoleStore as any)?.getSortedRoles?.(g);
        if (Array.isArray(roles)) return Math.max(0, roles.length - 1); // @everyone haric
    } catch { /* */ }
    try {
        const snap = (GuildRoleStore as any)?.getRolesSnapshot?.(g);
        if (snap) { const n = typeof snap.size === "number" ? snap.size : Object.keys(snap).length; if (n) return Math.max(0, n - 1); }
    } catch { /* */ }
    try {
        const r = guild(g)?.roles;
        if (r) { const n = typeof r.size === "number" ? r.size : Object.keys(r).length; if (n) return Math.max(0, n - 1); }
    } catch { /* */ }
    return 0;
}
function ownerName(g: string): string {
    try { const o = guild(g)?.ownerId; return o ? (UserStore.getUser?.(o)?.username ?? o) : "?"; } catch { return "?"; }
}
function iconUrl(g: string): string | null {
    try {
        const gg = guild(g);
        if (gg?.getIconURL) { const u = gg.getIconURL(96, true) || gg.getIconURL(96); if (u) return u; }
        if (gg?.icon) return `https://cdn.discordapp.com/icons/${g}/${gg.icon}.png?size=96`;
    } catch { /* */ }
    return null;
}

const TIERS = ["Yok", "Seviye 1", "Seviye 2", "Seviye 3"];

// ── CSS ─────────────────────────────────────────────────────────────────────
const CSS = `
.snxst{ padding:22px; width:620px; max-width:100%; box-sizing:border-box; color:#e7e9ec; font-size:14px;
  font-family:'gg sans',system-ui,-apple-system,sans-serif; animation:snxst-in .24s cubic-bezier(.2,.8,.2,1); }
.snxst *{ box-sizing:border-box; }
@keyframes snxst-in{ from{ opacity:0; transform:translateY(10px) scale(.985);} to{ opacity:1; transform:none; } }
@keyframes snxst-flow{ to{ background-position:200% 0; } }
.snxst-hero{ display:flex; align-items:center; gap:14px; }
.snxst-ring{ padding:2px; border-radius:16px; background:linear-gradient(135deg,#5865f2,#eb459e); box-shadow:0 6px 20px rgba(88,101,242,.45); flex:0 0 auto; }
.snxst-icon{ width:52px; height:52px; border-radius:14px; object-fit:cover; display:block; background:#1a1b20; }
.snxst-iconph{ width:52px; height:52px; border-radius:14px; display:grid; place-items:center; font-size:24px; font-weight:900; color:#fff; background:linear-gradient(135deg,#5865f2,#4752c4); }
.snxst-htitle{ font-size:19px; font-weight:900; line-height:1.05;
  background:linear-gradient(120deg,#fff,#b9c0ff 60%,#f0a6d6); -webkit-background-clip:text; background-clip:text; color:transparent; }
.snxst-hsub{ font-size:12px; color:#9aa0aa; margin-top:3px; }
.snxst-accent{ height:3px; border-radius:3px; margin:14px 0; background:linear-gradient(90deg,#5865f2,#eb459e,#5865f2);
  background-size:200% 100%; animation:snxst-flow 4s linear infinite; opacity:.9; }

.snxst-big{ display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px; }
.snxst-bcard{ background:linear-gradient(135deg,#22242b,#16171c); border:1px solid #2a2c31; border-radius:14px; padding:14px; position:relative; overflow:hidden; }
.snxst-bcard::before{ content:""; position:absolute; inset:0 0 auto 0; height:3px; }
.snxst-bcard.m::before{ background:linear-gradient(90deg,#34d57a,#1f9553); }
.snxst-bcard.b::before{ background:linear-gradient(90deg,#f0a92b,#eb459e); }
.snxst-blabel{ font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:#868b94; font-weight:800; display:flex; align-items:center; gap:6px; }
.snxst-bval{ font-size:26px; font-weight:900; margin-top:6px; line-height:1; }
.snxst-bsub{ font-size:11px; color:#99a0aa; margin-top:5px; }

.snxst-rows{ display:grid; grid-template-columns:1fr 1fr; gap:8px; }
.snxst-row{ display:flex; align-items:center; gap:11px; padding:10px 12px; background:#16171c; border:1px solid #2a2c31; border-radius:11px; transition:.12s; }
.snxst-row:hover{ background:#1c1e24; transform:translateX(2px); }
.snxst-ib{ width:30px; height:30px; border-radius:9px; display:grid; place-items:center; font-size:15px; flex:0 0 auto; color:#fff; }
.snxst-ib.c1{ background:linear-gradient(135deg,#5865f2,#4752c4); }
.snxst-ib.c2{ background:linear-gradient(135deg,#f0a92b,#c17910); }
.snxst-ib.c3{ background:linear-gradient(135deg,#34d57a,#1f9553); }
.snxst-ib.c4{ background:linear-gradient(135deg,#eb459e,#a1246b); }
.snxst-ib.c5{ background:linear-gradient(135deg,#00a8fc,#0a6bb1); }
.snxst-rl{ flex:1; font-size:13px; color:#b5bac1; }
.snxst-rv{ font-weight:800; font-size:14px; font-variant-numeric:tabular-nums; max-width:170px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.snxst-footer{ margin-top:16px; display:flex; justify-content:flex-end; }
.snxst-close{ background:linear-gradient(135deg,#2a2c32,#232529); border:1px solid #35383f; color:#fff; border-radius:9px; padding:9px 16px; cursor:pointer; font-weight:700; font-size:13px; transition:.12s; }
.snxst-close:hover{ filter:brightness(1.15); transform:translateY(-1px); }
`;

function Row({ cls, icon, label, value }: { cls: string; icon: string; label: string; value: any; }) {
    return (
        <div className="snxst-row">
            <span className={"snxst-ib " + cls}>{icon}</span>
            <span className="snxst-rl">{label}</span>
            <span className="snxst-rv">{value}</span>
        </div>
    );
}

function StatModal({ rootProps, guildId }: { rootProps: any; guildId: string; }) {
    const g = guildId;
    const gg = guild(g);
    const name = gg?.name ?? "Sunucu";
    const cc = channelCounts(g);
    const members = memberCount(g);
    const online = onlineCount(g);
    const boosts = gg?.premiumSubscriberCount ?? 0;
    const tier = TIERS[gg?.premiumTier ?? 0] ?? "?";
    const icon = iconUrl(g);

    return (
        <Modal {...rootProps} title={"Sunucu Istatistikleri"}>
            <div className="snxst">
                <style dangerouslySetInnerHTML={{ __html: CSS }} />

                <div className="snxst-hero">
                    <div className="snxst-ring">
                        {icon
                            ? <img className="snxst-icon" src={icon} alt="" />
                            : <div className="snxst-iconph">{(name[0] || "S").toUpperCase()}</div>}
                    </div>
                    <div style={{ minWidth: 0 }}>
                        <div className="snxst-htitle">Sunucu Istatistikleri</div>
                        <div className="snxst-hsub">{name}</div>
                    </div>
                </div>
                <div className="snxst-accent" />

                <div className="snxst-big">
                    <div className="snxst-bcard m">
                        <div className="snxst-blabel">👥 Uyeler</div>
                        <div className="snxst-bval">{fmt(members)}</div>
                        <div className="snxst-bsub">{typeof online === "number" ? `🟢 ${online.toLocaleString()} cevrimici` : "toplam uye"}</div>
                    </div>
                    <div className="snxst-bcard b">
                        <div className="snxst-blabel">🚀 Boost</div>
                        <div className="snxst-bval">{boosts}</div>
                        <div className="snxst-bsub">{tier}</div>
                    </div>
                </div>

                <div className="snxst-rows">
                    <Row cls="c1" icon="💬" label="Yazi kanali" value={cc.text} />
                    <Row cls="c5" icon="🔊" label="Ses kanali" value={cc.voice} />
                    <Row cls="c4" icon="🎭" label="Rol sayisi" value={roleCount(g)} />
                    <Row cls="c2" icon="👑" label="Sahip" value={ownerName(g)} />
                    <Row cls="c3" icon="📅" label="Kurulus" value={createdDate(g)} />
                </div>

                <div className="snxst-footer">
                    <button className="snxst-close" onClick={rootProps.onClose}>Kapat</button>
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
        openModal(props => <StatModal rootProps={props} guildId={gid} />, { modalKey: "snx-stat" });
    };
    return (
        <ChatBarButton tooltip="Sunucu Istatistikleri" onClick={open} buttonProps={{ "aria-haspopup": "dialog" }}>
            <StatIcon />
        </ChatBarButton>
    );
};

// Sunucu sag-tik menusu + sunucu adi popout'una "Snx Istatistik" ekle
const ctxPatch: NavContextMenuPatchCallback = (children, props: any) => {
    const g = props?.guild;
    if (!g?.id) return;
    const item = (
        <Menu.MenuItem
            id="snx-stat-ctx"
            label="Snx Istatistik"
            action={() => openModal(p => <StatModal rootProps={p} guildId={g.id} />, { modalKey: "snx-stat" })}
        />
    );
    const group = findGroupChildrenByChildId("privacy", children);
    if (group) group.push(item); else children.push(item);
};

export default definePlugin({
    name: "SunucuStat",
    description: "Sunucu istatistikleri: uye/cevrimici, boost/seviye, yazi/ses kanali, rol, sahip, kurulus. Yazi kutusundaki 📊 ikonundan VEYA sunucu adina/sag tik menusunden acilir.",
    authors: [{ name: "North", id: 376097269797093377n }],
    dependencies: ["ChatInputButtonAPI"],
    tags: ["Utility"],
    chatBarButton: { icon: StatIconComponent, render: StatBtn },
    contextMenus: {
        "guild-context": ctxPatch,
        "guild-header-popout": ctxPatch
    }
});
