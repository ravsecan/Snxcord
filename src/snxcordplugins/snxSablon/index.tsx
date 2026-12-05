/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SnxSablon — hazir mesaj sablonlarini kaydet, yazi kutusundan tek tikla yapistir.
 * Yazi kutusunun yaninda 📋 ikonu; listeden sec -> mesaj kutusuna eklenir. Ekle/sil var.
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { definePluginSettings } from "@api/Settings";
import { insertTextIntoChatInputBox } from "@utils/discord";
import definePlugin, { OptionType } from "@utils/types";
import { Modal, openModal, Toasts, useState } from "@webpack/common";

type Tpl = { n: string; c: string; };

const settings = definePluginSettings({
    data: { type: OptionType.STRING, description: "Sablonlar (otomatik yonetilir, elle duzenleme gerekmez)", default: "[]" }
});

function load(): Tpl[] {
    try { const a = JSON.parse(settings.store.data || "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
}
function save(list: Tpl[]) {
    try { settings.store.data = JSON.stringify(list); } catch { /* yok say */ }
}

const btn = (bg: string): any => ({ background: bg, color: "#fff", border: "none", borderRadius: "8px", padding: "8px 13px", cursor: "pointer", fontSize: "13px", fontWeight: 700 });
const inp = (): any => ({ width: "100%", background: "#1e1f22", color: "#dbdee1", border: "1px solid #3f4147", borderRadius: "8px", padding: "9px 12px", fontSize: "13px", boxSizing: "border-box", outline: "none" });

function SablonModal({ rootProps }: { rootProps: any; }) {
    const [list, setList] = useState<Tpl[]>(load());
    const [name, setName] = useState("");
    const [content, setContent] = useState("");

    const refresh = (l: Tpl[]) => { setList(l); save(l); };
    const add = () => {
        if (!name.trim() || !content.trim()) { Toasts.show({ message: "Ad ve icerik gir", id: Toasts.genId(), type: Toasts.Type.FAILURE }); return; }
        refresh([...list, { n: name.trim(), c: content }]);
        setName(""); setContent("");
    };
    const del = (i: number) => refresh(list.filter((_, idx) => idx !== i));
    const use = (c: string) => {
        try { insertTextIntoChatInputBox(c); }
        catch { try { navigator.clipboard.writeText(c); Toasts.show({ message: "Panoya kopyalandi", id: Toasts.genId(), type: Toasts.Type.MESSAGE }); } catch { /* yok */ } }
        rootProps.onClose();
    };

    return (
        <Modal {...rootProps} title="📋 Sablonlar">
            <div style={{ padding: "16px", color: "#dbdee1", minWidth: "400px", fontSize: "14px" }}>
                {list.length === 0
                    ? <div style={{ opacity: .6, marginBottom: "12px" }}>Henuz sablon yok. Asagidan ekle.</div>
                    : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "7px", maxHeight: "220px", overflowY: "auto", marginBottom: "14px" }}>
                            {list.map((t, i) => (
                                <div key={i} style={{ display: "flex", alignItems: "center", gap: "8px", background: "#1e1f22", border: "1px solid #2b2d31", borderRadius: "9px", padding: "9px 11px" }}>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontWeight: 700 }}>{t.n}</div>
                                        <div style={{ fontSize: "12px", opacity: .6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.c}</div>
                                    </div>
                                    <button onClick={() => use(t.c)} style={btn("#5865f2")}>Kullan</button>
                                    <button onClick={() => del(i)} style={btn("#4e5058")}>Sil</button>
                                </div>
                            ))}
                        </div>
                    )}

                <div style={{ borderTop: "1px solid #2b2d31", paddingTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
                    <input style={inp()} placeholder="Sablon adi (orn: gm)" value={name} onChange={(e: any) => setName(e.target.value)} />
                    <textarea style={{ ...inp(), minHeight: "60px", resize: "vertical", fontFamily: "inherit" }} placeholder="Icerik..." value={content} onChange={(e: any) => setContent(e.target.value)} />
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <button onClick={add} style={btn("#248046")}>+ Ekle</button>
                        <button onClick={rootProps.onClose} style={btn("#4e5058")}>Kapat</button>
                    </div>
                </div>
            </div>
        </Modal>
    );
}

const ClipIcon = ({ height = 20, width = 20, color, className }: any) => (
    <svg viewBox="0 0 24 24" height={height} width={width} className={className}>
        <path fill={color ?? "currentColor"} d="M9 2a2 2 0 0 0-2 2H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-1a2 2 0 0 0-2-2H9zm0 2h6v2H9V4zm-1 6h8v1.6H8V10zm0 3.4h8V15H8v-1.6zm0 3.4h5v1.6H8v-1.6z" />
    </svg>
);
const ClipIconComponent: any = ({ height = 20, width = 20, className }: any) => <ClipIcon height={height} width={width} className={className} />;

const SablonBtn: ChatBarButtonFactory = ({ isMainChat }) => {
    if (!isMainChat) return null;
    return (
        <ChatBarButton tooltip="Sablonlar" onClick={() => openModal(props => <SablonModal rootProps={props} />)} buttonProps={{ "aria-haspopup": "dialog" }}>
            <ClipIcon />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "Sablon",
    description: "Hazir mesaj sablonlarini kaydet, yazi kutusundaki 📋 ikonundan tek tikla yapistir. Ekle/sil destekli, kalici kaydedilir.",
    authors: [{ name: "North", id: 376097269797093377n }],
    dependencies: ["ChatInputButtonAPI"],
    tags: ["Chat", "Utility"],
    settings,
    chatBarButton: { icon: ClipIconComponent, render: SablonBtn }
});
