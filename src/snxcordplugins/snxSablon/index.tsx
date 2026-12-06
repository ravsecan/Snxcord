/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Sablon — hazir mesaj sablonlarini kaydet, yazi kutusundan tek tikla yapistir.
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { definePluginSettings } from "@api/Settings";
import { insertTextIntoChatInputBox } from "@utils/discord";
import definePlugin, { OptionType } from "@utils/types";
import { Modal, openModal, Toasts, useState } from "@webpack/common";

type Tpl = { n: string; c: string; };

const settings = definePluginSettings({
    data: { type: OptionType.STRING, description: "Sablonlar (otomatik yonetilir)", default: "[]" }
});

function load(): Tpl[] { try { const a = JSON.parse(settings.store.data || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } }
function save(list: Tpl[]) { try { settings.store.data = JSON.stringify(list); } catch { /* */ } }

const CSS = `
.snxsb{ padding:20px; width:440px; max-width:100%; box-sizing:border-box; color:#e7e9ec; font-size:14px;
  font-family:'gg sans',system-ui,-apple-system,sans-serif; animation:snxsb-in .24s cubic-bezier(.2,.8,.2,1); }
.snxsb *{ box-sizing:border-box; }
@keyframes snxsb-in{ from{opacity:0;transform:translateY(10px) scale(.985);} to{opacity:1;transform:none;} }
@keyframes snxsb-flow{ to{ background-position:200% 0; } }
.snxsb-hero{ display:flex; align-items:center; gap:13px; }
.snxsb-badge{ width:46px; height:46px; border-radius:14px; display:grid; place-items:center; font-size:22px; color:#fff;
  background:linear-gradient(135deg,#5865f2,#eb459e); box-shadow:0 6px 20px rgba(88,101,242,.45); flex:0 0 auto; }
.snxsb-title{ font-size:18px; font-weight:900; background:linear-gradient(120deg,#fff,#b9c0ff 60%,#f0a6d6);
  -webkit-background-clip:text; background-clip:text; color:transparent; }
.snxsb-sub{ font-size:12px; color:#9aa0aa; margin-top:3px; }
.snxsb-accent{ height:3px; border-radius:3px; margin:14px 0; background:linear-gradient(90deg,#5865f2,#eb459e,#5865f2);
  background-size:200% 100%; animation:snxsb-flow 4s linear infinite; opacity:.9; }
.snxsb-h{ font-size:11px; letter-spacing:.09em; text-transform:uppercase; color:#868b94; margin:4px 0 8px; font-weight:800; }
.snxsb-list{ display:flex; flex-direction:column; gap:7px; max-height:230px; overflow-y:auto; padding-right:4px; }
.snxsb-list::-webkit-scrollbar{ width:8px; } .snxsb-list::-webkit-scrollbar-thumb{ background:#2a2c31; border-radius:4px; }
.snxsb-item{ display:flex; align-items:center; gap:10px; background:#15161a; border:1px solid #2a2c31; border-radius:11px; padding:10px 12px; transition:.12s; }
.snxsb-item:hover{ background:#1c1e24; border-color:#3a3d44; transform:translateX(2px); }
.snxsb-iname{ font-weight:700; }
.snxsb-ic{ font-size:12px; opacity:.6; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.snxsb-empty{ text-align:center; color:#6d7178; font-style:italic; padding:14px; background:#15161a; border:1px dashed #2a2c31; border-radius:11px; }
.snxsb-form{ margin-top:14px; border-top:1px solid #2a2c31; padding-top:14px; display:flex; flex-direction:column; gap:9px; }
.snxsb-input{ background:#15161a; border:1px solid #2a2c31; border-radius:9px; padding:10px 12px; color:#e7e9ec; font-size:13px; outline:none; transition:.15s; width:100%; }
.snxsb-input:focus{ border-color:#5865f2; box-shadow:0 0 0 3px rgba(88,101,242,.22); }
textarea.snxsb-input{ min-height:64px; resize:vertical; font-family:inherit; }
.snxsb-btn{ border:1px solid rgba(255,255,255,.06); border-radius:9px; padding:9px 14px; cursor:pointer; font-size:13px; font-weight:700; color:#fff; transition:transform .12s,filter .12s; }
.snxsb-btn:hover{ transform:translateY(-2px); filter:brightness(1.13); }
.snxsb-blurple{ background:linear-gradient(135deg,#6873ff,#4752c4); box-shadow:0 5px 16px rgba(88,101,242,.4); }
.snxsb-green{ background:linear-gradient(135deg,#34d57a,#1f9553); box-shadow:0 5px 16px rgba(45,199,112,.34); }
.snxsb-slate{ background:linear-gradient(135deg,#2a2c32,#232529); border-color:#35383f; }
`;

function Panel({ rootProps }: { rootProps: any; }) {
    const [list, setList] = useState<Tpl[]>(load());
    const [name, setName] = useState("");
    const [content, setContent] = useState("");

    const refresh = (l: Tpl[]) => { setList(l); save(l); };
    const add = () => {
        if (!name.trim() || !content.trim()) { Toasts.show({ message: "Ad ve icerik gir", id: Toasts.genId(), type: Toasts.Type.FAILURE }); return; }
        refresh([...list, { n: name.trim(), c: content }]); setName(""); setContent("");
    };
    const del = (i: number) => refresh(list.filter((_, idx) => idx !== i));
    const use = (c: string) => {
        try { insertTextIntoChatInputBox(c); }
        catch { try { navigator.clipboard.writeText(c); Toasts.show({ message: "Panoya kopyalandi", id: Toasts.genId(), type: Toasts.Type.MESSAGE }); } catch { /* */ } }
        rootProps.onClose();
    };

    return (
        <Modal {...rootProps} title="Sablonlar">
            <div className="snxsb">
                <style dangerouslySetInnerHTML={{ __html: CSS }} />
                <div className="snxsb-hero">
                    <div className="snxsb-badge">📋</div>
                    <div style={{ minWidth: 0 }}>
                        <div className="snxsb-title">Sablonlar</div>
                        <div className="snxsb-sub">Hazir mesajlari tek tikla yapistir</div>
                    </div>
                </div>
                <div className="snxsb-accent" />

                {list.length === 0
                    ? <div className="snxsb-empty">Henuz sablon yok. Asagidan ekle.</div>
                    : (
                        <div className="snxsb-list">
                            {list.map((t, i) => (
                                <div key={i} className="snxsb-item">
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div className="snxsb-iname">{t.n}</div>
                                        <div className="snxsb-ic">{t.c}</div>
                                    </div>
                                    <button className="snxsb-btn snxsb-blurple" onClick={() => use(t.c)}>Kullan</button>
                                    <button className="snxsb-btn snxsb-slate" onClick={() => del(i)}>Sil</button>
                                </div>
                            ))}
                        </div>
                    )}

                <div className="snxsb-form">
                    <div className="snxsb-h">Yeni sablon</div>
                    <input className="snxsb-input" placeholder="Ad (orn: gm)" value={name} onChange={(e: any) => setName(e.target.value)} />
                    <textarea className="snxsb-input" placeholder="Icerik..." value={content} onChange={(e: any) => setContent(e.target.value)} />
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <button className="snxsb-btn snxsb-green" onClick={add}>+ Ekle</button>
                        <button className="snxsb-btn snxsb-slate" onClick={rootProps.onClose}>Kapat</button>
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
        <ChatBarButton tooltip="Sablonlar" onClick={() => openModal(props => <Panel rootProps={props} />, { modalKey: "snx-sablon" })} buttonProps={{ "aria-haspopup": "dialog" }}>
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
