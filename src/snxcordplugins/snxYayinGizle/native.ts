/*
 * Snxcord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * YayinGizle (native) — Discord penceresini ekran kaydindan/yayindan haric tutar.
 * setContentProtection(true): pencere ekranda normal gorunur ama ekran yakalama
 * (OBS, screenshot, Discord ekran paylasimi dahil) icinde gorunmez.
 */

import { BrowserWindow, IpcMainInvokeEvent } from "electron";

export async function setProtection(e: IpcMainInvokeEvent, on: boolean) {
    try {
        const win = BrowserWindow.fromWebContents(e.sender);
        if (!win) return false;
        win.setContentProtection(on);
        return true;
    } catch {
        return false;
    }
}
