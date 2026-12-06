/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Snipe — bir kanalda silinen SON mesaji gosterir (ghost ping yakalama).
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import definePlugin from "@utils/types";
import { Modal, openModal, SelectedChannelStore, Toasts, UserStore } from "@webpack/common";

type Cached = { id: string; author: string; authorId: string; content: string; ts: number; };

const recent = new Map<string, Cached[]>();
const lastDeleted = new Map<string, Cached>();
const CAP = 50;

function remember(channelId: string, m: Cached) {
    let arr = recent.get(channelId);
    if (!arr) { arr = []; recent.set(channelId, arr); }
    arr.push(m);
    if (arr.length > CAP) arr.splice(0, arr.length - CAP);
}

function avatarUrl(id: string, size = 64): string {
    try {
        const u = UserStore.getUser?.(id);
        if (u?.getAvatarURL) return u.getAvatarURL(undefined, size);
        if (u?.avatar) return `https://cdn.discordapp.com/avatars/${id}/${u.avatar}.png?size=${size}`;
    } catch { /* */ }
    let i = 0;
    try { i = Number((BigInt(id) >> 22n) % 6n); } catch { i = 0; }
    return `https://cdn.discordapp.com/embed/avatars/${i}.png`;
}

const CSS = `
.snxsn{ padding:20px; width:400px; max-width:100%; box-sizing:border-box; color:#e7e9ec; font-size:14px;
  font-family:'gg sans',system-ui,-apple-system,sans-serif; animation:snxsn-in .24s cubic-bezier(.2,.8,.2,1); }
.snxsn *{ box-sizing:border-box; }
@keyframes snxsn-in{ from{opacity:0;transform:translateY(10px) scale(.985);} to{opacity:1;transform:none;} }
@keyframes snxsn-flow{ to{ background-position:200% 0; } }
.snxsn-hero{ display:flex; align-items:center; gap:13px; }
.snxsn-badge{ width:46px; height:46px; border-radius:14px; display:grid; place-items:center; font-size:22px; color:#fff;
  background:linear-gradient(135deg,#8b5cf6,#5865f2); box-shadow:0 6px 20px rgba(139,92,246,.45); flex:0 0 auto; }
.snxsn-title{ font-size:18px; font-weight:900; background:linear-gradient(120deg,#fff,#c9bbff 60%,#b9c0ff);
  -webkit-background-clip:text; background-clip:text; color:transparent; }
.snxsn-sub{ font-size:12px; color:#9aa0aa; margin-top:3px; }
.snxsn-accent{ height:3px; border-radius:3px; margin:14px 0; background:linear-gradient(90deg,#8b5cf6,#5865f2,#8b5cf6);
  background-size:200% 100%; animation:snxsn-flow 4s linear infinite; opacity:.9; }
.snxsn-card{ background:linear-gradient(135deg,#202228,#141518); border:1px solid #2a2c31; border-radius:14px; padding:14px; }
.snxsn-top{ display:flex; align-items:center; gap:10px; margin-bottom:10px; }
.snxsn-ring{ padding:2px; border-radius:50%; background:linear-gradient(135deg,#8b5cf6,#5865f2); flex:0 0 auto; }
.snxsn-av{ width:34px; height:34px; border-radius:50%; display:block; border:2px solid #141518; }
.snxsn-auth{ font-weight:800; font-size:15px; }
.snxsn-time{ font-size:11px; color:#80848e; margin-top:1px; }
.snxsn-body{ white-space:pre-wrap; word-break:break-word; line-height:1.5; background:#15161a; border:1px solid #2a2c31; border-radius:10px; padding:11px 13px; font-size:14px; }
.snxsn-foot{ margin-top:16px; display:flex; justify-content:flex-end; }
.snxsn-btn{ border:1px solid #35383f; border-radius:10px; padding:9px 16px; cursor:pointer; font-size:13px; font-weight:700; color:#fff;
  background:linear-gradient(135deg,#2a2c32,#232529); transition:transform .12s,filter .12s; }
.snxsn-btn:hover{ transform:translateY(-2px); filter:brightness(1.13); }
`;

function SnipeModal({ rootProps, msg }: { rootProps: any; msg: Cached | null; }) {
    return (
        <Modal {...rootProps} title="Snipe">
            <div className="snxsn">
                <style dangerouslySetInnerHTML={{ __html: CSS }} />
                <div className="snxsn-hero">
                    <div className="snxsn-badge">👻</div>
                    <div style={{ minWidth: 0 }}>
                        <div className="snxsn-title">Silinen Mesaj</div>
                        <div className="snxsn-sub">Bu kanalda yakalanan son silinen</div>
                    </div>
                </div>
                <div className="snxsn-accent" />

                {msg ? (
                    <div className="snxsn-card">
                        <div className="snxsn-top">
                            <div className="snxsn-ring"><img className="snxsn-av" src={avatarUrl(msg.authorId, 64)} alt="" /></div>
                            <div>
                                <div className="snxsn-auth">{msg.author}</div>
                                <div className="snxsn-time">{new Date(msg.ts).toLocaleString()}</div>
                            </div>
                        </div>
                        <div className="snxsn-body">{msg.content || "(bos / sadece ek dosya)"}</div>
                    </div>
                ) : (
                    <div className="snxsn-card" style={{ textAlign: "center", color: "#99a0aa" }}>
                        Bu kanalda henuz silinen mesaj yakalanmadi.<br />
                        <span style={{ fontSize: "12px", opacity: .7 }}>Biri mesaj atip silince burada gorunur.</span>
                    </div>
                )}

                <div className="snxsn-foot">
                    <button className="snxsn-btn" onClick={rootProps.onClose}>Kapat</button>
                </div>
            </div>
        </Modal>
    );
}

const GhostIcon = ({ height = 20, width = 20, color, className }: any) => (
    <svg viewBox="0 0 24 24" height={height} width={width} className={className}>
        <path fill={color ?? "currentColor"} d="M12 2a8 8 0 0 0-8 8v10l2.5-2 2 2 2-2 2 2 2-2 2.5 2V10a8 8 0 0 0-8-8zm-2.6 7.6a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6zm5.2 0a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6z" />
    </svg>
);
const GhostIconComponent: any = ({ height = 20, width = 20, className }: any) => <GhostIcon height={height} width={width} className={className} />;

const SnipeBtn: ChatBarButtonFactory = ({ isMainChat }) => {
    if (!isMainChat) return null;
    const open = () => {
        const ch = SelectedChannelStore.getChannelId?.();
        const m = (ch ? lastDeleted.get(ch) : null) ?? null;
        openModal(props => <SnipeModal rootProps={props} msg={m} />, { modalKey: "snx-snipe" });
    };
    return (
        <ChatBarButton tooltip="Snipe - son silinen mesaj" onClick={open} buttonProps={{ "aria-haspopup": "dialog" }}>
            <GhostIcon />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "Snipe",
    description: "Bir kanalda silinen son mesaji gosterir (yazi kutusundaki hayalet ikonu). Ghost ping yakalamak icin. Mesajlar sadece bellekte tutulur.",
    authors: [{ name: "North", id: 376097269797093377n }],
    dependencies: ["ChatInputButtonAPI"],
    tags: ["Chat", "Utility"],
    chatBarButton: { icon: GhostIconComponent, render: SnipeBtn },
    flux: {
        MESSAGE_CREATE({ message }: any) {
            try {
                if (!message || !message.channel_id) return;
                remember(message.channel_id, {
                    id: message.id,
                    author: message.author?.global_name || message.author?.username || "?",
                    authorId: message.author?.id ?? "0",
                    content: String(message.content ?? ""),
                    ts: Date.now()
                });
            } catch { /* */ }
        },
        MESSAGE_DELETE(e: any) {
            try {
                const channelId = e?.channelId ?? e?.channel_id;
                const id = e?.id;
                if (!channelId || !id) return;
                const found = recent.get(channelId)?.find(m => m.id === id);
                if (found) lastDeleted.set(channelId, found);
            } catch { /* */ }
        }
    },
    stop() { recent.clear(); lastDeleted.clear(); }
});
