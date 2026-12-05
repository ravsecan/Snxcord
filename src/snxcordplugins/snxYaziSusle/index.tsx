/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SnxYaziSusle — AC/KAPA yazi stili.
 * Yazi kutusunun yaninda ✨ ikonu; bir stil sec (acik), sen normal yazarsin,
 * mesaj karsiya O STILDE gider. Kapat dersen normal gider. Buton acikken yesil yanar.
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { Modal, openModal } from "@webpack/common";

function mapR(s: string, U: number, L: number, D: number): string {
    return [...s].map(c => {
        const k = c.codePointAt(0)!;
        if (k >= 65 && k <= 90 && U) return String.fromCodePoint(U + (k - 65));
        if (k >= 97 && k <= 122 && L) return String.fromCodePoint(L + (k - 97));
        if (k >= 48 && k <= 57 && D) return String.fromCodePoint(D + (k - 48));
        return c;
    }).join("");
}
const SMALL: Record<string, string> = { a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", f: "ꜰ", g: "ɢ", h: "ʜ", i: "ɪ", j: "ᴊ", k: "ᴋ", l: "ʟ", m: "ᴍ", n: "ɴ", o: "ᴏ", p: "ᴘ", q: "ϙ", r: "ʀ", s: "s", t: "ᴛ", u: "ᴜ", v: "ᴠ", w: "ᴡ", x: "x", y: "ʏ", z: "ᴢ" };
const LEET: Record<string, string> = { a: "4", A: "4", e: "3", E: "3", "ı": "1", I: "1", i: "1", "İ": "1", o: "0", O: "0", "ö": "0", "Ö": "0", u: "7", U: "7", "ü": "7", "Ü": "7" };

const STYLES: { name: string; fn: (s: string) => string; }[] = [
    { name: "Kalin", fn: s => mapR(s, 0x1D400, 0x1D41A, 0x1D7CE) },
    { name: "Daktilo", fn: s => mapR(s, 0x1D670, 0x1D68A, 0x1D7F6) },
    { name: "Genis", fn: s => mapR(s, 0xFF21, 0xFF41, 0xFF10) },
    { name: "Daire", fn: s => [...s].map(c => { const k = c.codePointAt(0)!; if (k >= 65 && k <= 90) return String.fromCodePoint(0x24B6 + (k - 65)); if (k >= 97 && k <= 122) return String.fromCodePoint(0x24D0 + (k - 97)); return c; }).join("") },
    { name: "Kucuk", fn: s => [...s.toLowerCase()].map(c => SMALL[c] ?? c).join("") },
    { name: "Rakam", fn: s => [...s].map(c => LEET[c] ?? c).join("") }
];

const settings = definePluginSettings({
    active: {
        type: OptionType.STRING,
        description: "Aktif stil (bos = kapali). Yazi kutusundaki ✨ butonundan ayarla.",
        default: ""
    }
});

function transform(text: string): string {
    try {
        const st = STYLES.find(s => s.name === settings.store.active);
        return st ? st.fn(text) : text;
    } catch { return text; }
}

// ── Secici (ac/kapa) ──────────────────────────────────────────────────────────
const row = (on: boolean): any => ({
    display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px",
    background: on ? "linear-gradient(135deg,rgba(67,181,129,.22),rgba(67,181,129,.06))" : "#1e1f22",
    border: "1px solid " + (on ? "#43b581" : "#2b2d31"), borderRadius: "10px", padding: "11px 13px", cursor: "pointer", transition: ".12s"
});

function Picker({ rootProps }: { rootProps: any; }) {
    const { active } = settings.use(["active"]);
    const set = (name: string) => { settings.store.active = name; };

    return (
        <Modal {...rootProps} title="✨ Yazi Stili (ac/kapa)">
            <div style={{ padding: "16px", color: "#dbdee1", minWidth: "380px", fontSize: "14px" }}>
                <div style={{ fontSize: "12px", opacity: .7, marginBottom: "12px" }}>
                    Bir stil sec; yazdigin her mesaj o stilde gider. "Kapali" dersen normal gider.
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {/* Kapali */}
                    <div style={row(active === "")} onClick={() => set("")}>
                        <span style={{ fontWeight: 700 }}>Kapali (normal yazi)</span>
                        <span style={{ color: active === "" ? "#43b581" : "#80848e", fontWeight: 800 }}>{active === "" ? "ACIK ✓" : "sec"}</span>
                    </div>
                    {/* Stiller */}
                    {STYLES.map(st => {
                        const on = active === st.name;
                        const preview = st.fn("Ornek 123");
                        return (
                            <div key={st.name} style={row(on)} onClick={() => set(st.name)}>
                                <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                                    <span style={{ fontWeight: 700 }}>{st.name}</span>
                                    <span style={{ fontSize: "13px", opacity: .75, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{preview}</span>
                                </span>
                                <span style={{ color: on ? "#43b581" : "#80848e", fontWeight: 800, flex: "0 0 auto" }}>{on ? "ACIK ✓" : "sec"}</span>
                            </div>
                        );
                    })}
                </div>
                <div style={{ textAlign: "right", marginTop: "16px" }}>
                    <button onClick={rootProps.onClose} style={{ background: "#4e5058", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 16px", cursor: "pointer", fontWeight: 700 }}>Kapat</button>
                </div>
            </div>
        </Modal>
    );
}

// ── Ikon ──────────────────────────────────────────────────────────────────────
const SparkIcon = ({ height = 20, width = 20, color, className }: any) => (
    <svg viewBox="0 0 24 24" height={height} width={width} className={className}>
        <path fill={color ?? "currentColor"} d="M12 2l1.8 4.9L18.7 8.7l-4.9 1.8L12 15.4l-1.8-4.9L5.3 8.7l4.9-1.8L12 2z" />
        <path fill={color ?? "currentColor"} d="M18.5 13l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9.9-2.4z" opacity="0.8" />
    </svg>
);
const SparkIconComponent: any = ({ height = 20, width = 20, className }: any) => <SparkIcon height={height} width={width} className={className} />;

const SusleBtn: ChatBarButtonFactory = ({ isMainChat }) => {
    if (!isMainChat) return null;
    const { active } = settings.use(["active"]);
    const on = !!active;
    return (
        <ChatBarButton
            tooltip={on ? `Yazi Stili: ${active} (ACIK)` : "Yazi Stili (kapali)"}
            onClick={() => openModal(props => <Picker rootProps={props} />)}
            buttonProps={{ "aria-haspopup": "dialog" }}>
            <SparkIcon color={on ? "#43b581" : undefined} />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "YaziSusle",
    description: "Ac/kapa yazi stili: yazi kutusundaki ✨ ikonundan bir stil sec (Kalin/Daktilo/Genis/Daire/Kucuk/Rakam), yazdigin her mesaj o stilde gider. Kapali dersen normal gider. Buton acikken yesil yanar.",
    authors: [{ name: "North", id: 376097269797093377n }],
    dependencies: ["ChatInputButtonAPI"],
    tags: ["Chat", "Fun", "Utility"],
    settings,

    chatBarButton: { icon: SparkIconComponent, render: SusleBtn },

    onBeforeMessageSend(_channelId: string, message: any) {
        try {
            if (settings.store.active && message?.content) message.content = transform(message.content);
        } catch { /* yok say */ }
    }
});
