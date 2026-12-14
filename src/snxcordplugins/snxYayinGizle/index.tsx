/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * YayinGizle — ekran paylasiminda (yayinda) Discord'u izleyenlerden gizler.
 * Teknik: setContentProtection ile Discord penceresi ekran YAKALAMASINA girmez.
 * - Sen ekraninda Discord'u normal gorursun.
 * - Yayini izleyenler Discord'u (mesajlar dahil) GOREMEZ.
 * Not: tek tek mesaj degil, tum Discord penceresi yakalamadan cikarilir
 * (yayin = ekranin birebir kaydi oldugu icin baska yolu yok).
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import { Toasts, useEffect, UserStore, useState } from "@webpack/common";

const logger = new Logger("YayinGizle");
const Native = VencordNative.pluginHelpers.YayinGizle as PluginNative<typeof import("./native")>;

const settings = definePluginSettings({
    auto: {
        type: OptionType.BOOLEAN,
        description: "Yayin (ekran paylasimi) acilinca otomatik gizle, kapaninca geri ac",
        default: true
    },
    notify: {
        type: OptionType.BOOLEAN,
        description: "Acilip kapandiginda bildirim goster",
        default: true
    }
});

let manualOn = false;      // butonla elle acildi mi
let streaming = false;     // su an BEN yayindayim (ekran paylasimi)
let lastApplied = false;   // son uygulanan durum (cift bildirim olmasin)
const subs = new Set<() => void>();
function notify() { subs.forEach(f => { try { f(); } catch { /* yok say */ } }); }

function myId(): string | null {
    try { return UserStore.getCurrentUser()?.id ?? null; } catch { return null; }
}
function isMine(streamKey?: string) {
    const id = myId();
    return !!id && !!streamKey && streamKey.endsWith(id);
}
function isEffectiveOn() { return manualOn || (settings.store.auto && streaming); }

async function apply(showToast = false) {
    const on = isEffectiveOn();
    try {
        const ok = await Native?.setProtection(on);
        if (ok === false) logger.warn("setProtection uygulanamadi (native yok?)");
    } catch (e) {
        logger.error("apply hatasi", e);
    }
    if (showToast && settings.store.notify && on !== lastApplied) {
        Toasts.show({
            message: on
                ? "YayinGizle ACIK — Discord yayina yakalanmaz, sen gorursun"
                : "YayinGizle KAPALI",
            id: Toasts.genId(),
            type: Toasts.Type.MESSAGE
        });
    }
    lastApplied = on;
}

function toggleManual() {
    manualOn = !manualOn;
    apply(true);
    notify();
}

const ShieldIcon = ({ active }: { active?: boolean; }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24">
        <path fill={active ? "#ff3b3b" : "currentColor"} d="M12 2l7 3v6c0 4.4-3 8.3-7 9-4-.7-7-4.6-7-9V5l7-3Z" />
        {active
            ? <path fill="#fff" d="M10.6 14.3L8 11.7 9.1 10.6l1.5 1.5 3.3-3.3L15 9.9l-4.4 4.4Z" />
            : <path stroke="#fff" strokeWidth="1.8" strokeLinecap="round" d="M6 5l12 13" />}
    </svg>
);
const ShieldIconComponent: any = ({ className }: any) => <span className={className}><ShieldIcon /></span>;

const StreamHideButton: ChatBarButtonFactory = ({ isMainChat }) => {
    if (!isMainChat) return null;
    const [, setN] = useState(0);
    useEffect(() => {
        const f = () => setN(n => n + 1);
        subs.add(f);
        return () => void subs.delete(f);
    }, []);
    const on = isEffectiveOn();
    return (
        <ChatBarButton
            tooltip={on
                ? "YayinGizle: ACIK (Discord yayina yakalanmaz, sen gorursun) — kapatmak icin tikla"
                : "YayinGizle: KAPALI — acmak icin tikla"}
            onClick={toggleManual}
            buttonProps={{ "aria-pressed": on }}
        >
            <ShieldIcon active={on} />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "YayinGizle",
    description: "Ekran paylasiminda Discord'u izleyenlerden gizler: sen normal gorursun, yayini izleyenler goremez. Yazi kutusundaki kalkan ikonuyla ac/kapa; istege bagli yayin acilinca otomatik.",
    authors: [{ name: "North", id: 376097269797093377n }],
    tags: ["Stream", "Privacy", "Utility"],
    dependencies: ["ChatInputButtonAPI"],
    settings,
    chatBarButton: { icon: ShieldIconComponent, render: StreamHideButton },

    flux: {
        STREAM_CREATE({ streamKey }: { streamKey: string; }) {
            try {
                if (isMine(streamKey)) { streaming = true; apply(true); notify(); }
            } catch (e) { logger.error("STREAM_CREATE", e); }
        },
        STREAM_DELETE({ streamKey }: { streamKey?: string; }) {
            try {
                if (!streamKey || isMine(streamKey)) { streaming = false; apply(true); notify(); }
            } catch (e) { logger.error("STREAM_DELETE", e); }
        }
    },

    start() {
        manualOn = false;
        streaming = false;
        lastApplied = false;
        apply(false);
    },

    stop() {
        manualOn = false;
        streaming = false;
        try { Native?.setProtection(false); } catch { /* yok say */ }
        subs.clear();
        lastApplied = false;
    }
});
