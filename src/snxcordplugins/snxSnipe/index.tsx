/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SnxSnipe — bir kanalda silinen SON mesaji gosterir (ghost ping yakalama).
 * Yazi kutusunun yaninda hayalet ikonu; tiklayinca o kanalda en son silineni gosterir.
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import definePlugin from "@utils/types";
import { Modal, openModal, SelectedChannelStore, Toasts } from "@webpack/common";

type Cached = { id: string; author: string; content: string; ts: number; };

const recent = new Map<string, Cached[]>();     // channelId -> son mesajlar (tampon)
const lastDeleted = new Map<string, Cached>();   // channelId -> son silinen
const CAP = 50;

function remember(channelId: string, m: Cached) {
    let arr = recent.get(channelId);
    if (!arr) { arr = []; recent.set(channelId, arr); }
    arr.push(m);
    if (arr.length > CAP) arr.splice(0, arr.length - CAP);
}

// ── Ikon ──────────────────────────────────────────────────────────────────────
const GhostIcon = ({ height = 20, width = 20, color, className }: any) => (
    <svg viewBox="0 0 24 24" height={height} width={width} className={className}>
        <path fill={color ?? "currentColor"} d="M12 2a8 8 0 0 0-8 8v10l2.5-2 2 2 2-2 2 2 2-2 2.5 2V10a8 8 0 0 0-8-8zm-2.6 7.6a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6zm5.2 0a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6z" />
    </svg>
);
const GhostIconComponent: any = ({ height = 20, width = 20, className }: any) =>
    <GhostIcon height={height} width={width} className={className} />;

// ── Modal ─────────────────────────────────────────────────────────────────────
function SnipeModal({ rootProps, msg }: { rootProps: any; msg: Cached; }) {
    return (
        <Modal {...rootProps} title="👻 Snipe — silinen mesaj">
            <div style={{ padding: "18px", color: "#dbdee1", minWidth: "360px", fontSize: "14px" }}>
                <div style={{ fontWeight: 700, marginBottom: "6px" }}>{msg.author}</div>
                <div style={{ whiteSpace: "pre-wrap", background: "#1e1f22", padding: "10px 12px", borderRadius: "8px", lineHeight: 1.5 }}>
                    {msg.content || "(bos / sadece ek dosya)"}
                </div>
                <div style={{ opacity: .6, fontSize: "11px", marginTop: "8px" }}>{new Date(msg.ts).toLocaleString()}</div>
                <div style={{ textAlign: "right", marginTop: "14px" }}>
                    <button onClick={rootProps.onClose} style={{ background: "#4e5058", color: "#fff", border: "none", borderRadius: "6px", padding: "8px 16px", cursor: "pointer", fontWeight: 600 }}>Kapat</button>
                </div>
            </div>
        </Modal>
    );
}

// ── Chatbar butonu ──────────────────────────────────────────────────────────────
const SnipeBtn: ChatBarButtonFactory = ({ isMainChat }) => {
    if (!isMainChat) return null;
    const open = () => {
        const ch = SelectedChannelStore.getChannelId?.();
        const m = ch ? lastDeleted.get(ch) : null;
        if (!m) { Toasts.show({ message: "Bu kanalda yakalanan silinen mesaj yok", id: Toasts.genId(), type: Toasts.Type.MESSAGE }); return; }
        openModal(props => <SnipeModal rootProps={props} msg={m} />);
    };
    return (
        <ChatBarButton tooltip="Snipe — son silinen mesaj" onClick={open} buttonProps={{ "aria-haspopup": "dialog" }}>
            <GhostIcon />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "Snipe",
    description: "Bir kanalda silinen son mesaji gosterir (yazi kutusundaki hayalet ikonu). Ghost ping yakalamak icin ideal. Mesajlar sadece bellekte tutulur, Discord kapaninca gider.",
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
                    content: String(message.content ?? ""),
                    ts: Date.now()
                });
            } catch { /* yok say */ }
        },
        MESSAGE_DELETE(e: any) {
            try {
                const channelId = e?.channelId ?? e?.channel_id;
                const id = e?.id;
                if (!channelId || !id) return;
                const arr = recent.get(channelId);
                const found = arr?.find(m => m.id === id);
                if (found) lastDeleted.set(channelId, found);
            } catch { /* yok say */ }
        }
    },

    stop() {
        recent.clear();
        lastDeleted.clear();
    }
});
