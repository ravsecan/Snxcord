/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * SnxModPanel — yonetim paneli (HERKESE ACIK, sik GUI).
 * Acma: yazi kutusundaki kalkan ikonu veya INSERT tusu.
 * Sekmeler: Ses / Rol / Ceza / Isim.
 * Ozellikler: ID/isimle uye arama, avatarli secim, uye bilgisi, sebep (audit-log),
 *   rol ver/al, timeout, kick/ban, isim, TOPLU ses, SON ISLEMI GERI AL.
 * Yetki Discord sunucu tarafinda kontrol edilir (yetkin yoksa "yetkin yok (403)").
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { findStoreLazy } from "@webpack";
import { Modal, openModal, RestAPI, SelectedChannelStore, Toasts, UserStore, useState } from "@webpack/common";

const logger = new Logger("SnxModPanel");

const SelectedGuildStore: any = findStoreLazy("SelectedGuildStore");
const GuildStore: any = findStoreLazy("GuildStore");
const GuildRoleStore: any = findStoreLazy("GuildRoleStore");
const GuildMemberStore: any = findStoreLazy("GuildMemberStore");
const VoiceStateStore: any = findStoreLazy("VoiceStateStore");
const GuildChannelStore: any = findStoreLazy("GuildChannelStore");

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ── yardimcilar ────────────────────────────────────────────────────────────────
function toast(msg: string, type: number) {
    try { Toasts.show({ message: msg, id: Toasts.genId(), type }); } catch { /* yok say */ }
}
const ok = (m: string) => toast("✓ " + m, Toasts.Type.SUCCESS);
const bad = (m: string) => toast("✗ " + m, Toasts.Type.FAILURE);

function errText(e: any): string {
    const status = e?.status ?? e?.body?.code;
    if (status === 403) return "yetkin yok (403)";
    if (status === 404) return "bulunamadi (404)";
    if (status === 429) return "cok hizli (429)";
    const m = e?.body?.message;
    return m ? String(m) : ("hata " + (status ?? ""));
}

function myId(): string | null {
    try { return UserStore.getCurrentUser()?.id ?? null; } catch { return null; }
}
function currentGuildId(): string | null {
    try { return SelectedGuildStore.getGuildId?.() ?? null; } catch { return null; }
}
function guildName(g: string): string {
    try { return GuildStore.getGuild?.(g)?.name ?? "sunucu"; } catch { return "sunucu"; }
}
function nameOf(g: string, id: string): string {
    try {
        const nick = GuildMemberStore.getNick?.(g, id);
        const u = UserStore.getUser?.(id);
        return nick || u?.globalName || u?.username || id;
    } catch { return id; }
}
function avatarUrl(id: string, size = 64): string {
    try {
        const u = UserStore.getUser?.(id);
        if (u?.getAvatarURL) return u.getAvatarURL(undefined, size);
        if (u?.avatar) return `https://cdn.discordapp.com/avatars/${id}/${u.avatar}.png?size=${size}`;
    } catch { /* devam */ }
    let i = 0;
    try { i = Number((BigInt(id) >> 22n) % 6n); } catch { i = 0; }
    return `https://cdn.discordapp.com/embed/avatars/${i}.png`;
}
function accountDate(id: string): string {
    try { return new Date(Number((BigInt(id) >> 22n) + 1420070400000n)).toLocaleDateString(); } catch { return "?"; }
}
function joinDate(g: string, u: string): string {
    try { const j = GuildMemberStore.getMember?.(g, u)?.joinedAt; return j ? new Date(j).toLocaleDateString() : "?"; } catch { return "?"; }
}
function myVoiceMembers(): string[] {
    try {
        const me = myId();
        const vch = SelectedChannelStore.getVoiceChannelId?.();
        if (!vch) return [];
        const states = VoiceStateStore.getVoiceStatesForChannel?.(vch) ?? {};
        return Object.keys(states).filter(id => id !== me);
    } catch { return []; }
}
function voiceChannels(g: string): { id: string; name: string; }[] {
    try {
        const ch = GuildChannelStore.getChannels?.(g);
        const vocal = ch?.VOCAL ?? [];
        return vocal.map((x: any) => x?.channel ?? x).filter(Boolean).map((c: any) => ({ id: c.id, name: c.name }));
    } catch { return []; }
}
function guildRoles(g: string): { id: string; name: string; color: number; }[] {
    let roles: any = {};
    try { roles = GuildRoleStore?.getRoles?.(g) ?? {}; } catch { /* devam */ }
    if (!roles || !Object.keys(roles).length) { try { roles = GuildStore.getGuild?.(g)?.roles ?? {}; } catch { /* devam */ } }
    try {
        return Object.values(roles)
            .filter((r: any) => r && r.id !== g && !r.managed)
            .sort((a: any, b: any) => (b.position ?? 0) - (a.position ?? 0))
            .map((r: any) => ({ id: r.id, name: r.name, color: r.color }));
    } catch { return []; }
}
function memberRoles(g: string, u: string): string[] {
    try { return GuildMemberStore.getMember?.(g, u)?.roles ?? []; } catch { return []; }
}
async function searchMembers(g: string, q: string): Promise<{ id: string; name: string; }[]> {
    const res = await RestAPI.get({ url: `/guilds/${g}/members/search`, query: { query: q, limit: 8 } });
    return (res.body ?? []).map((x: any) => ({ id: x.user.id, name: x.nick || x.user.global_name || x.user.username || x.user.id }));
}

// ── islemler (sebep destekli) ────────────────────────────────────────────────
function opts(url: string, body?: any, reason?: string) {
    const o: any = { url };
    if (body !== undefined) o.body = body;
    if (reason) o.headers = { "X-Audit-Log-Reason": String(reason).slice(0, 400) };
    return o;
}
function patchMember(g: string, u: string, body: any, reason?: string) {
    return RestAPI.patch(opts(`/guilds/${g}/members/${u}`, body, reason));
}
const act = {
    disconnect: (g: string, u: string) => patchMember(g, u, { channel_id: null }),
    move: (g: string, u: string, ch: string) => patchMember(g, u, { channel_id: ch }),
    mute: (g: string, u: string, v: boolean) => patchMember(g, u, { mute: v }),
    deaf: (g: string, u: string, v: boolean) => patchMember(g, u, { deaf: v }),
    timeout: (g: string, u: string, sec: number, r?: string) =>
        patchMember(g, u, { communication_disabled_until: sec ? new Date(Date.now() + sec * 1000).toISOString() : null }, r),
    nick: (g: string, u: string, nick: string, r?: string) => patchMember(g, u, { nick }, r),
    kick: (g: string, u: string, r?: string) => RestAPI.del(opts(`/guilds/${g}/members/${u}`, undefined, r)),
    ban: (g: string, u: string, delSec: number, r?: string) => RestAPI.put(opts(`/guilds/${g}/bans/${u}`, { delete_message_seconds: delSec || 0 }, r)),
    unban: (g: string, u: string) => RestAPI.del(opts(`/guilds/${g}/bans/${u}`)),
    addRole: (g: string, u: string, role: string, r?: string) => RestAPI.put(opts(`/guilds/${g}/members/${u}/roles/${role}`, undefined, r)),
    delRole: (g: string, u: string, role: string, r?: string) => RestAPI.del(opts(`/guilds/${g}/members/${u}/roles/${role}`, undefined, r))
};
async function run(label: string, p: Promise<any>): Promise<boolean> {
    try { await p; ok(label); return true; }
    catch (e: any) { logger.error(label, e); bad(errText(e)); return false; }
}

// ── CSS ─────────────────────────────────────────────────────────────────────
const CSS = `
.snxmp{ padding:20px 20px 18px; width:490px; max-width:100%; box-sizing:border-box; color:#e7e9ec; font-size:14px;
  font-family:'gg sans',system-ui,-apple-system,sans-serif; animation:snxmp-in .24s cubic-bezier(.2,.8,.2,1); }
.snxmp *{ box-sizing:border-box; }
@keyframes snxmp-in{ from{ opacity:0; transform:translateY(10px) scale(.985);} to{ opacity:1; transform:none; } }
@keyframes snxmp-flow{ to{ background-position:200% 0; } }
@keyframes snxmp-pulse{ 0%,100%{ box-shadow:0 6px 22px rgba(88,101,242,.45);} 50%{ box-shadow:0 6px 30px rgba(235,69,158,.55);} }

.snxmp-hero{ display:flex; align-items:center; gap:13px; }
.snxmp-badge{ width:46px; height:46px; border-radius:14px; display:grid; place-items:center; color:#fff;
  background:linear-gradient(135deg,#5865f2,#eb459e); animation:snxmp-pulse 3.5s ease-in-out infinite; flex:0 0 auto; }
.snxmp-htitle{ font-size:20px; font-weight:900; letter-spacing:.01em; line-height:1.05;
  background:linear-gradient(120deg,#ffffff,#b9c0ff 60%,#f0a6d6); -webkit-background-clip:text; background-clip:text; color:transparent; }
.snxmp-hsub{ font-size:12px; color:#9aa0aa; margin-top:2px; display:flex; align-items:center; gap:5px; }
.snxmp-dotg{ width:7px; height:7px; border-radius:50%; background:#2dc770; box-shadow:0 0 8px #2dc770; }
.snxmp-accent{ height:3px; border-radius:3px; margin:14px 0; background:linear-gradient(90deg,#5865f2,#eb459e,#5865f2);
  background-size:200% 100%; animation:snxmp-flow 4s linear infinite; opacity:.9; }

.snxmp-h{ font-size:11px; letter-spacing:.1em; text-transform:uppercase; color:#868b94; margin:14px 0 7px; font-weight:800; }
.snxmp-field{ display:flex; gap:8px; }
.snxmp-ibox{ position:relative; flex:1; display:flex; min-width:0; }
.snxmp-ibox .snxmp-ico{ position:absolute; left:11px; top:50%; transform:translateY(-50%); opacity:.45; font-size:13px; pointer-events:none; }
.snxmp-ibox .snxmp-input{ padding-left:32px; }
.snxmp-input{ flex:1; background:#15161a; border:1px solid #2a2c31; border-radius:10px; padding:10px 12px; color:#e7e9ec;
  font-size:13px; outline:none; transition:.15s; min-width:0; }
.snxmp-input::placeholder{ color:#5f646d; }
.snxmp-input:focus{ border-color:#5865f2; box-shadow:0 0 0 3px rgba(88,101,242,.22); background:#171922; }
select.snxmp-input{ cursor:pointer; }

.snxmp-btn{ border:1px solid rgba(255,255,255,.06); border-radius:10px; padding:10px 13px; cursor:pointer; font-size:13px;
  font-weight:700; color:#fff; transition:transform .12s,box-shadow .12s,filter .12s; display:inline-flex; align-items:center;
  justify-content:center; gap:6px; white-space:nowrap; letter-spacing:.01em; }
.snxmp-btn:hover:not(:disabled){ transform:translateY(-2px); filter:brightness(1.14); }
.snxmp-btn:active:not(:disabled){ transform:translateY(0) scale(.98); filter:brightness(.95); }
.snxmp-btn:disabled{ opacity:.35; cursor:not-allowed; }
.snxmp-blurple{ background:linear-gradient(135deg,#6873ff,#4752c4); box-shadow:0 5px 16px rgba(88,101,242,.4); }
.snxmp-slate{ background:linear-gradient(135deg,#2a2c32,#232529); border-color:#35383f; }
.snxmp-slate:hover:not(:disabled){ background:linear-gradient(135deg,#32353c,#2a2c32); }
.snxmp-red{ background:linear-gradient(135deg,#ff4d52,#9c1c1f); box-shadow:0 5px 16px rgba(242,63,67,.42); }
.snxmp-amber{ background:linear-gradient(135deg,#ffb53b,#c17910); box-shadow:0 5px 16px rgba(240,169,43,.34); color:#2a1c00; }
.snxmp-green{ background:linear-gradient(135deg,#34d57a,#1f9553); box-shadow:0 5px 16px rgba(45,199,112,.34); }

.snxmp-chips{ display:flex; gap:6px; flex-wrap:wrap; }
.snxmp-chip{ display:flex; align-items:center; gap:7px; background:#15161a; border:1px solid #2a2c31; border-radius:20px;
  padding:3px 11px 3px 3px; cursor:pointer; font-size:12px; color:#dbdee1; transition:.15s; }
.snxmp-chip:hover{ border-color:#5865f2; background:#1c1e25; transform:translateY(-1px); }
.snxmp-chip.on{ border-color:transparent; background:linear-gradient(135deg,rgba(88,101,242,.4),rgba(235,69,158,.28)); box-shadow:0 0 0 2px rgba(88,101,242,.5); }
.snxmp-av{ width:22px; height:22px; border-radius:50%; object-fit:cover; }

.snxmp-target{ display:flex; align-items:center; gap:13px; margin:13px 0; padding:13px 15px; border-radius:16px;
  background:linear-gradient(135deg,#22242b,#141519); border:1px solid #2a2c31; position:relative; overflow:hidden; }
.snxmp-target::before{ content:""; position:absolute; inset:0 auto 0 0; width:3px; background:linear-gradient(#5865f2,#eb459e); }
.snxmp-target.empty{ justify-content:center; color:#6d7178; font-style:italic; }
.snxmp-target.empty::before{ display:none; }
.snxmp-ring{ padding:2px; border-radius:50%; background:linear-gradient(135deg,#5865f2,#eb459e); box-shadow:0 0 16px rgba(88,101,242,.5); flex:0 0 auto; }
.snxmp-avbig{ width:48px; height:48px; border-radius:50%; object-fit:cover; display:block; border:2px solid #141519; }
.snxmp-tname{ font-weight:800; font-size:16px; line-height:1.1; }
.snxmp-tid{ font-size:11px; color:#80848e; margin-top:2px; font-variant-numeric:tabular-nums; }
.snxmp-tinfo{ font-size:11px; color:#99a0aa; margin-top:4px; }
.snxmp-x{ margin-left:auto; background:#2a2c31; border:none; color:#b5bac1; width:28px; height:28px; border-radius:9px; cursor:pointer; font-size:13px; flex:0 0 auto; transition:.15s; }
.snxmp-x:hover{ background:#f23f43; color:#fff; transform:rotate(90deg); }

.snxmp-tabs{ display:flex; gap:4px; background:#101115; border:1px solid #212328; border-radius:12px; padding:5px; margin:15px 0 13px; }
.snxmp-tab{ flex:1; border:none; background:none; color:#868b94; font-weight:800; font-size:13px; padding:9px 4px; border-radius:9px; cursor:pointer; transition:.15s; }
.snxmp-tab:hover{ color:#dbdee1; background:rgba(255,255,255,.03); }
.snxmp-tab.on{ color:#fff; background:linear-gradient(135deg,#5865f2,#4752c4); box-shadow:0 5px 14px rgba(88,101,242,.45); }

.snxmp-grid2{ display:grid; grid-template-columns:1fr 1fr; gap:8px; }
.snxmp-grid3{ display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; }
.snxmp-full{ width:100%; }
.snxmp-chk{ display:flex; align-items:center; gap:8px; font-size:12px; color:#b5bac1; margin:8px 0; cursor:pointer; user-select:none; }
.snxmp-chk input{ accent-color:#5865f2; width:15px; height:15px; }

.snxmp-rolewrap{ max-height:180px; overflow-y:auto; display:flex; flex-direction:column; gap:5px; padding-right:4px; }
.snxmp-rolewrap::-webkit-scrollbar{ width:8px; }
.snxmp-rolewrap::-webkit-scrollbar-thumb{ background:#2a2c31; border-radius:4px; }
.snxmp-rolewrap::-webkit-scrollbar-thumb:hover{ background:#3a3d44; }
.snxmp-role{ display:flex; align-items:center; gap:10px; padding:8px 11px; background:#15161a; border:1px solid #2a2c31; border-radius:10px; cursor:pointer; transition:.12s; }
.snxmp-role:hover{ background:#1c1e25; border-color:#3a3d44; transform:translateX(2px); }
.snxmp-role.has{ border-color:#2dc770; background:linear-gradient(135deg,rgba(45,199,112,.18),rgba(45,199,112,.04)); }
.snxmp-dot{ width:13px; height:13px; border-radius:50%; flex:0 0 auto; box-shadow:0 0 6px rgba(0,0,0,.4); }
.snxmp-rname{ flex:1; font-size:13px; font-weight:600; }
.snxmp-rtag{ font-size:11px; font-weight:800; }

.snxmp-undo{ margin:11px 0 0; }
.snxmp-footer{ margin-top:17px; display:flex; justify-content:flex-end; }
`;

const TIMEOUTS = [{ t: "60sn", s: 60 }, { t: "5dk", s: 300 }, { t: "10dk", s: 600 }, { t: "1sa", s: 3600 }, { t: "1gun", s: 86400 }, { t: "Kaldir", s: 0 }];

// ── Panel ─────────────────────────────────────────────────────────────────────
function Panel({ rootProps, guildId }: { rootProps: any; guildId: string; }) {
    const g = guildId;
    const [tab, setTab] = useState<"ses" | "rol" | "ceza" | "isim">("ses");
    const [idInput, setIdInput] = useState("");
    const [nameQ, setNameQ] = useState("");
    const [results, setResults] = useState<{ id: string; name: string; }[]>([]);
    const [target, setTarget] = useState("");
    const [reason, setReason] = useState("");
    const [nick, setNick] = useState("");
    const [moveCh, setMoveCh] = useState("");
    const [banDel, setBanDel] = useState(false);
    const [bulk, setBulk] = useState(false);
    const [cKick, setCKick] = useState(false);
    const [cBan, setCBan] = useState(false);
    const [undo, setUndo] = useState<{ label: string; make: () => Promise<any>; } | null>(null);
    const [, setRoleTick] = useState(0);

    const vMembers = myVoiceMembers();
    const vChannels = voiceChannels(g);
    const roles = tab === "rol" ? guildRoles(g) : [];

    const pick = (id: string) => { setTarget(id); setCKick(false); setCBan(false); };
    const clear = () => { setTarget(""); setCKick(false); setCBan(false); };
    const useId = () => { const v = idInput.trim(); if (/^\d{15,22}$/.test(v)) pick(v); else bad("gecerli bir ID gir"); };
    const doSearch = async () => {
        const q = nameQ.trim();
        if (q.length < 2) { bad("en az 2 harf yaz"); return; }
        try { setResults(await searchMembers(g, q)); } catch (e: any) { bad(errText(e)); }
    };
    const d = !target;
    const r = reason.trim() || undefined;

    const doVoice = async (label: string, single: (id: string) => Promise<any>, undoMake?: () => Promise<any>) => {
        if (bulk) {
            const ids = myVoiceMembers();
            if (!ids.length) { bad("ses kanalinda kimse yok"); return; }
            let done = 0;
            for (const id of ids) { try { await single(id); done++; } catch { /* devam */ } await sleep(400); }
            ok(`${done}/${ids.length} ${label}`); setUndo(null);
        } else {
            if (!target) { bad("once uye sec"); return; }
            if (await run(label, single(target)) && undoMake) setUndo({ label: "geri al: " + label, make: undoMake });
        }
    };
    const toggleRole = async (roleId: string, has: boolean) => {
        if (!target) { bad("once uye sec"); return; }
        const okr = has ? await run("rol alindi", act.delRole(g, target, roleId, r)) : await run("rol verildi", act.addRole(g, target, roleId, r));
        if (okr) setRoleTick(t => t + 1);
    };

    return (
        <Modal {...rootProps} title={"Snx Yonetim"}>
            <div className="snxmp">
                <style dangerouslySetInnerHTML={{ __html: CSS }} />

                {/* Hero */}
                <div className="snxmp-hero">
                    <div className="snxmp-badge"><ShieldIcon height={25} width={25} color="#fff" /></div>
                    <div style={{ minWidth: 0 }}>
                        <div className="snxmp-htitle">Yonetim Paneli</div>
                        <div className="snxmp-hsub"><span className="snxmp-dotg" />{guildName(g)}</div>
                    </div>
                </div>
                <div className="snxmp-accent" />

                {/* Hedef: ID */}
                <div className="snxmp-h">Hedef uye — ID ile</div>
                <div className="snxmp-field">
                    <div className="snxmp-ibox"><span className="snxmp-ico">#</span>
                        <input className="snxmp-input" placeholder="Kullanici ID..." value={idInput}
                            onChange={(e: any) => setIdInput(e.target.value)} onKeyDown={(e: any) => { if (e.key === "Enter") useId(); }} />
                    </div>
                    <button className="snxmp-btn snxmp-blurple" onClick={useId}>Kullan</button>
                </div>

                {/* Hedef: isim */}
                <div className="snxmp-h">...veya isimle ara</div>
                <div className="snxmp-field">
                    <div className="snxmp-ibox"><span className="snxmp-ico">🔍</span>
                        <input className="snxmp-input" placeholder="Isim yaz..." value={nameQ}
                            onChange={(e: any) => setNameQ(e.target.value)} onKeyDown={(e: any) => { if (e.key === "Enter") doSearch(); }} />
                    </div>
                    <button className="snxmp-btn snxmp-slate" onClick={doSearch}>Ara</button>
                </div>
                {results.length > 0 && (
                    <div className="snxmp-chips" style={{ marginTop: "7px" }}>
                        {results.map(m => (
                            <div key={m.id} className={"snxmp-chip" + (target === m.id ? " on" : "")} onClick={() => pick(m.id)}>
                                <img className="snxmp-av" src={avatarUrl(m.id, 32)} alt="" />{m.name}
                            </div>
                        ))}
                    </div>
                )}

                {vMembers.length > 0 && (
                    <>
                        <div className="snxmp-h">...veya ses kanalindakiler</div>
                        <div className="snxmp-chips">
                            {vMembers.map(id => (
                                <div key={id} className={"snxmp-chip" + (target === id ? " on" : "")} onClick={() => pick(id)}>
                                    <img className="snxmp-av" src={avatarUrl(id, 32)} alt="" />{nameOf(g, id)}
                                </div>
                            ))}
                        </div>
                    </>
                )}

                {/* Secili kart */}
                {target ? (
                    <div className="snxmp-target">
                        <div className="snxmp-ring"><img className="snxmp-avbig" src={avatarUrl(target, 64)} alt="" /></div>
                        <div style={{ minWidth: 0 }}>
                            <div className="snxmp-tname">{nameOf(g, target)}</div>
                            <div className="snxmp-tid">{target}</div>
                            <div className="snxmp-tinfo">📅 {accountDate(target)} · 📥 {joinDate(g, target)}</div>
                        </div>
                        <button className="snxmp-x" onClick={clear} title="Temizle">✕</button>
                    </div>
                ) : (
                    <div className="snxmp-target empty">Once bir uye sec (ID / isim / ses)</div>
                )}

                {/* Sebep */}
                <div className="snxmp-ibox" style={{ width: "100%" }}><span className="snxmp-ico">📝</span>
                    <input className="snxmp-input" placeholder="Sebep (opsiyonel, audit-log)" value={reason} onChange={(e: any) => setReason(e.target.value)} />
                </div>

                {/* Geri al */}
                {undo && (
                    <div className="snxmp-undo">
                        <button className="snxmp-btn snxmp-green snxmp-full" onClick={async () => { if (await run(undo.label, undo.make())) setUndo(null); }}>↩️ {undo.label}</button>
                    </div>
                )}

                {/* Sekmeler */}
                <div className="snxmp-tabs">
                    <button className={"snxmp-tab" + (tab === "ses" ? " on" : "")} onClick={() => setTab("ses")}>🔊 Ses</button>
                    <button className={"snxmp-tab" + (tab === "rol" ? " on" : "")} onClick={() => setTab("rol")}>🎭 Rol</button>
                    <button className={"snxmp-tab" + (tab === "ceza" ? " on" : "")} onClick={() => setTab("ceza")}>⚖️ Ceza</button>
                    <button className={"snxmp-tab" + (tab === "isim" ? " on" : "")} onClick={() => setTab("isim")}>✏️ Isim</button>
                </div>

                {/* SES */}
                {tab === "ses" && (
                    <>
                        <label className="snxmp-chk">
                            <input type="checkbox" checked={bulk} onChange={(e: any) => setBulk(e.target.checked)} />
                            🔁 Ses kanalindaki HERKESE uygula (toplu)
                        </label>
                        <div className="snxmp-grid2">
                            <button disabled={!bulk && d} className="snxmp-btn snxmp-red" onClick={() => doVoice("sesten atildi", id => act.disconnect(g, id))}>🔌 Sesten At</button>
                            <button disabled={!bulk && d} className="snxmp-btn snxmp-slate" onClick={() => doVoice("susturuldu", id => act.mute(g, id, true), () => act.mute(g, target, false))}>🔇 Sustur</button>
                            <button disabled={!bulk && d} className="snxmp-btn snxmp-slate" onClick={() => doVoice("susturma acildi", id => act.mute(g, id, false))}>🔈 Susturmayi Ac</button>
                            <button disabled={!bulk && d} className="snxmp-btn snxmp-slate" onClick={() => doVoice("sagirlastirildi", id => act.deaf(g, id, true), () => act.deaf(g, target, false))}>🎧 Sagirlastir</button>
                            <button disabled={!bulk && d} className="snxmp-btn snxmp-slate" onClick={() => doVoice("sagiri acildi", id => act.deaf(g, id, false))}>🔉 Sagiri Ac</button>
                        </div>
                        {vChannels.length > 0 && (
                            <div className="snxmp-field" style={{ marginTop: "8px" }}>
                                <select className="snxmp-input" value={moveCh} onChange={(e: any) => setMoveCh(e.target.value)}>
                                    <option value="">➡️ Odaya tasi...</option>
                                    {vChannels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                                <button disabled={(!bulk && d) || !moveCh} className="snxmp-btn snxmp-blurple" onClick={() => doVoice("tasindi", id => act.move(g, id, moveCh))}>Tasi</button>
                            </div>
                        )}
                    </>
                )}

                {/* ROL */}
                {tab === "rol" && (
                    <>
                        {d && <div className="snxmp-tinfo" style={{ marginBottom: "8px" }}>Once bir uye sec.</div>}
                        {roles.length === 0
                            ? <div className="snxmp-tinfo">Rol bulunamadi (ya da yuklenmedi).</div>
                            : (
                                <div className="snxmp-rolewrap">
                                    {roles.map(role => {
                                        const has = memberRoles(g, target).includes(role.id);
                                        const hex = "#" + (role.color ? role.color.toString(16).padStart(6, "0") : "99aab5");
                                        return (
                                            <div key={role.id} className={"snxmp-role" + (has ? " has" : "")} onClick={() => !d && toggleRole(role.id, has)}>
                                                <span className="snxmp-dot" style={{ background: hex }} />
                                                <span className="snxmp-rname">{role.name}</span>
                                                <span className="snxmp-rtag" style={{ color: has ? "#2dc770" : "#868b94" }}>{has ? "VAR ✓" : "+ Ver"}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                    </>
                )}

                {/* CEZA */}
                {tab === "ceza" && (
                    <>
                        <div className="snxmp-h">Timeout</div>
                        <div className="snxmp-grid3">
                            {TIMEOUTS.map(x => (
                                <button key={x.t} disabled={d} className={"snxmp-btn " + (x.s ? "snxmp-amber" : "snxmp-green")}
                                    onClick={async () => { if (await run(x.s ? "timeout verildi" : "timeout kaldirildi", act.timeout(g, target, x.s, r)) && x.s) setUndo({ label: "timeout kaldir", make: () => act.timeout(g, target, 0, r) }); }}>
                                    {x.s ? "⏱️ " : "✅ "}{x.t}
                                </button>
                            ))}
                        </div>
                        <div className="snxmp-h" style={{ color: "#f23f43" }}>Tehlikeli</div>
                        <button disabled={d} className={"snxmp-btn snxmp-full " + (cKick ? "snxmp-red" : "snxmp-slate")}
                            onClick={() => { if (!cKick) { setCKick(true); return; } run("sunucudan atildi", act.kick(g, target, r)); setCKick(false); }}>
                            {cKick ? "⚠️ Emin misin? (tekrar bas)" : "👢 Sunucudan At (kick)"}
                        </button>
                        <label className="snxmp-chk">
                            <input type="checkbox" checked={banDel} onChange={(e: any) => setBanDel(e.target.checked)} />
                            Yasaklarken son 7 gun mesajlarini sil
                        </label>
                        <button disabled={d} className={"snxmp-btn snxmp-full " + (cBan ? "snxmp-red" : "snxmp-slate")}
                            onClick={async () => { if (!cBan) { setCBan(true); return; } if (await run("yasaklandi", act.ban(g, target, banDel ? 604800 : 0, r))) setUndo({ label: "yasagi kaldir", make: () => act.unban(g, target) }); setCBan(false); }}>
                            {cBan ? "⚠️ Emin misin? (tekrar bas)" : "🔨 Yasakla (ban)"}
                        </button>
                    </>
                )}

                {/* ISIM */}
                {tab === "isim" && (
                    <>
                        <div className="snxmp-h">Isim degistir (bos = sifirla)</div>
                        <div className="snxmp-field">
                            <div className="snxmp-ibox"><span className="snxmp-ico">✏️</span>
                                <input className="snxmp-input" placeholder="Yeni isim" value={nick} onChange={(e: any) => setNick(e.target.value)} />
                            </div>
                            <button disabled={d} className="snxmp-btn snxmp-blurple" onClick={() => run("isim degistirildi", act.nick(g, target, nick, r))}>Uygula</button>
                        </div>
                    </>
                )}

                <div className="snxmp-footer">
                    <button className="snxmp-btn snxmp-slate" onClick={rootProps.onClose}>Kapat</button>
                </div>
            </div>
        </Modal>
    );
}

function openPanel(g: string) {
    openModal((props: any) => <Panel rootProps={props} guildId={g} />, { modalKey: "snx-mod-panel" });
}
function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Insert") return;
    const g = currentGuildId();
    if (!g) { bad("panel icin bir sunucuda ol"); return; }
    e.preventDefault();
    openPanel(g);
}

const ShieldIcon = ({ height = 20, width = 20, color, className }: any) => (
    <svg viewBox="0 0 24 24" height={height} width={width} className={className}>
        <path fill={color ?? "currentColor"} d="M12 2l8 3v6c0 5-3.4 8.5-8 11-4.6-2.5-8-6-8-11V5l8-3z" opacity="0.95" />
        <path fill="rgba(0,0,0,.28)" d="M12 6l5 1.9V12c0 3.3-2.1 5.6-5 7-2.9-1.4-5-3.7-5-7V7.9L12 6z" />
    </svg>
);
const ShieldIconComponent: any = ({ height = 20, width = 20, className }: any) => <ShieldIcon height={height} width={width} className={className} />;

const PanelChatBarIcon: ChatBarButtonFactory = ({ channel, isMainChat }) => {
    if (!isMainChat) return null;
    const guildId = channel?.guild_id ?? currentGuildId();
    if (!guildId) return null;
    const open = () => { const g = channel?.guild_id ?? currentGuildId(); if (!g) { bad("sunucu bulunamadi"); return; } openPanel(g); };
    return (
        <ChatBarButton tooltip="Snx Yonetim Paneli (Insert)" onClick={open} buttonProps={{ "aria-haspopup": "dialog" }}>
            <ShieldIcon />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "ModPanel",
    description: "Yonetim paneli (herkese acik): Insert veya kalkan ikonu. Sekmeler Ses/Rol/Ceza/Isim. ID/isimle uye arama, uye bilgisi, sebep, rol ver/al, timeout, kick/ban, toplu ses, geri al. Yetki Discord tarafinda kontrol edilir.",
    authors: [{ name: "North", id: 376097269797093377n }],
    dependencies: ["ChatInputButtonAPI"],
    tags: ["Moderation", "Utility"],
    chatBarButton: { icon: ShieldIconComponent, render: PanelChatBarIcon },
    start() { document.addEventListener("keydown", onKeyDown); },
    stop() { document.removeEventListener("keydown", onKeyDown); }
});
