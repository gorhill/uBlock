/*******************************************************************************

    uBlock Origin Lite - a comprehensive, MV3-compliant content blocker
    Copyright (C) 2022-present Raymond Hill

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program.  If not, see {http://www.gnu.org/licenses/}.

    Home: https://github.com/gorhill/uBlock
*/

import { browser, runtime, sendMessage } from './ext.js';
import { dom, qs$ } from './dom.js';
import { i18n$ } from './i18n.js';
import punycode from './punycode.js';

/******************************************************************************/

const popupPanelData = {};
const  currentTab = {};
const tabURL = new URL(runtime.getURL('/'));

/******************************************************************************/

function renderAdminRules() {
    const { disabledFeatures: forbid = [] } = popupPanelData;
    if ( forbid.length === 0 ) { return; }
    dom.body.dataset.forbid = forbid.join(' ');
    qs$('#gotoZapper').hidden = forbid.includes('zapper');
    qs$('#gotoPicker').hidden = qs$('#gotoUnpicker').hidden = forbid.includes('picker');
    qs$('#gotoReport').hidden = forbid.includes('report');
}

/******************************************************************************/

const modeControls = qs$('#filteringModes');
const modeDescription = qs$('#modeDescription');
const modeTrack = qs$('.strength-track');
const modeLabels = qs$('.strength-labels');
const lastMode = 3;

function moveKnob(level) {
    modeControls.style.setProperty('--strength-position', `${level / lastMode * 100}%`);
}

function renderFilteringMode(level) {
    popupPanelData.level = level;
    dom.body.dataset.mode = level;
    moveKnob(level);

    const name = i18n$(`filteringMode${level}Name`);
    const locale = i18n$('@@ui_locale').replaceAll('_', '-');
    const title = name.charAt(0).toLocaleUpperCase(locale || undefined) + name.slice(1);
    modeControls.setAttribute('aria-valuenow', level);
    modeControls.setAttribute('aria-valuetext', title);
    dom.text('#modeName', title);
    modeDescription.classList.remove('error');
    modeDescription.textContent = i18n$(`popupMode${level}Description`);
    for ( const label of modeLabels.children ) {
        label.classList.toggle('selected', Number(label.dataset.level) === level);
    }
    qs$('#gotoPicker').disabled = level === 0;
    qs$('#gotoUnpicker').disabled = level === 0 || !popupPanelData.hasCustomFilters;
    qs$('#customFiltersHint').hidden = Boolean(popupPanelData.hasCustomFilters);
}

function canChangeMode() {
    return modeControls.hasAttribute('aria-disabled') === false &&
        modeControls.getAttribute('aria-busy') !== 'true';
}

async function commitFilteringMode(afterLevel) {
    if ( canChangeMode() === false ) { return; }
    const targetHostname = tabURL.hostname;
    const beforeLevel = popupPanelData.level;
    modeControls.classList.add('animating');
    if ( afterLevel === beforeLevel ) {
        moveKnob(beforeLevel);
        return;
    }

    moveKnob(afterLevel);
    modeControls.setAttribute('aria-busy', 'true');
    dom.text('#modeName', i18n$('popupModeApplying'));
    modeDescription.classList.remove('error');
    modeDescription.textContent = i18n$(`popupMode${beforeLevel}Description`);
    let actualLevel = beforeLevel;
    let failed = true;
    try {
        if ( afterLevel > 1 ) {
            if ( beforeLevel <= 1 ) {
                sendMessage({
                    what: 'setPendingFilteringMode',
                    tabId: currentTab.id,
                    url: tabURL.href,
                    hostname: targetHostname,
                    beforeLevel,
                    afterLevel,
                });
            }
            const granted = await browser.permissions.request({
                origins: [ `*://*.${targetHostname}/*` ],
            });
            if ( granted !== true ) { return; }
        }

        const response = await sendMessage({
            what: 'setFilteringMode',
            hostname: targetHostname,
            level: afterLevel,
        });
        if ( Number.isInteger(response) === false || response < 0 || response > lastMode ) { return; }
        actualLevel = response;
        failed = actualLevel !== afterLevel;
        if ( actualLevel !== beforeLevel && popupPanelData.autoReload ) {
            const justReload = tabURL.href === currentTab.url;
            self.setTimeout(( ) => {
                if ( justReload ) {
                    browser.tabs.reload(currentTab.id);
                } else {
                    browser.tabs.update(currentTab.id, { url: tabURL.href });
                }
            }, 437);
        }
    } catch {
    } finally {
        renderFilteringMode(actualLevel);
        if ( failed ) {
            modeDescription.classList.add('error');
            modeDescription.textContent = i18n$('popupFilteringModeChangeError');
        }
        modeControls.removeAttribute('aria-busy');
    }
}

let draggingPointer;

dom.on('.strength-card', 'click', '[data-level]', ev => {
    if ( draggingPointer !== undefined ) { return; }
    // Pointer release already handles track clicks, including the stop targets.
    if ( modeControls.contains(ev.target) && ev.detail !== 0 ) { return; }
    commitFilteringMode(Number(ev.target.dataset.level));
});

dom.on(modeControls, 'keydown', ev => {
    const rtl = dom.body.dir === 'rtl';
    const current = popupPanelData.level;
    let next;
    switch ( ev.key ) {
    case 'ArrowDown': next = current - 1; break;
    case 'ArrowUp': next = current + 1; break;
    case 'ArrowLeft': next = current + (rtl ? 1 : -1); break;
    case 'ArrowRight': next = current + (rtl ? -1 : 1); break;
    case 'Home': next = 0; break;
    case 'End': next = lastMode; break;
    default: return;
    }
    ev.preventDefault();
    if ( draggingPointer !== undefined ) { return; }
    commitFilteringMode(Math.max(0, Math.min(lastMode, next)));
});

function levelAtPointer(ev) {
    const { left, right, width } = modeTrack.getBoundingClientRect();
    const distance = dom.body.dir === 'rtl' ? right - ev.clientX : ev.clientX - left;
    return Math.max(0, Math.min(1, distance / width)) * lastMode;
}

dom.on(modeControls, 'pointerdown', ev => {
    if ( ev.button !== 0 || ev.isPrimary === false ) { return; }
    if ( draggingPointer !== undefined || canChangeMode() === false ) { return; }
    modeControls.focus();
    modeControls.setPointerCapture(ev.pointerId);
    draggingPointer = ev.pointerId;
    modeControls.classList.add('dragging');
    moveKnob(levelAtPointer(ev));
});

dom.on(modeControls, 'pointermove', ev => {
    if ( ev.pointerId !== draggingPointer ) { return; }
    moveKnob(levelAtPointer(ev));
});

function endDrag(ev) {
    if ( ev.pointerId !== draggingPointer ) { return; }
    draggingPointer = undefined;
    modeControls.classList.remove('dragging');
    if ( ev.type === 'pointerup' ) {
        commitFilteringMode(Math.round(levelAtPointer(ev)));
    } else {
        moveKnob(popupPanelData.level);
    }
}

dom.on(modeControls, 'pointerup', endDrag);
dom.on(modeControls, 'pointercancel', endDrag);
dom.on(modeControls, 'lostpointercapture', endDrag);

/******************************************************************************/

dom.on('#gotoMatchedRules', 'click', ev => {
    if ( ev.isTrusted !== true ) { return; }
    if ( ev.button !== 0 ) { return; }
    sendMessage({
        what: 'showMatchedRules',
        tabId: currentTab.id,
    });
});

/******************************************************************************/

dom.on('#gotoReport', 'click', ev => {
    if ( ev.isTrusted !== true ) { return; }
    let url;
    try {
        url = new URL(currentTab.url);
    } catch {
    }
    if ( url === undefined ) { return; }
    const reportURL = new URL(runtime.getURL('/report.html'));
    reportURL.searchParams.set('tabid', currentTab.id);
    reportURL.searchParams.set('url', tabURL.href);
    reportURL.searchParams.set('mode', popupPanelData.level);
    sendMessage({
        what: 'gotoURL',
        url: `${reportURL.pathname}${reportURL.search}`,
    });
});

/******************************************************************************/

dom.on('#gotoDashboard', 'click', ev => {
    if ( ev.isTrusted !== true ) { return; }
    if ( ev.button !== 0 ) { return; }
    runtime.openOptionsPage();
});

/******************************************************************************/

dom.on('#gotoZapper', 'click', ( ) => {
    if ( browser.scripting === undefined ) { return; }
    browser.scripting.executeScript({
        files: [ '/js/scripting/tool-overlay.js', '/js/scripting/zapper.js' ],
        target: { tabId: currentTab.id },
    });
    self.close();
});

/******************************************************************************/

dom.on('#gotoPicker', 'click', ( ) => {
    if ( browser.scripting === undefined ) { return; }
    browser.scripting.executeScript({
        files: [
            '/js/scripting/css-procedural-api.js',
            '/js/scripting/tool-overlay.js',
            '/js/scripting/picker.js',
        ],
        target: { tabId: currentTab.id },
    });
    self.close();
});

/******************************************************************************/

dom.on('#gotoUnpicker', 'click', ( ) => {
    if ( browser.scripting === undefined ) { return; }
    browser.scripting.executeScript({
        files: [
            '/js/scripting/css-procedural-api.js',
            '/js/scripting/tool-overlay.js',
            '/js/scripting/unpicker.js',
        ],
        target: { tabId: currentTab.id },
    });
    self.close();
});

/******************************************************************************/

async function init() {
    const [ tab ] = await browser.tabs.query({
        active: true,
        currentWindow: true,
    });
    if ( tab instanceof Object === false ) { return false; }
    Object.assign(currentTab, tab);

    let url;
    try {
        const strictBlockURL = runtime.getURL('/strictblock.');
        url = new URL(currentTab.url);
        if ( url.href.startsWith(strictBlockURL) ) {
            url = new URL(url.hash.slice(1));
        }
        tabURL.href = url.href || '';
    } catch {
    }
    if ( url === undefined ) { return false; }
    if ( url.hostname === '' ) { return false; }
    if ( /^https?:/.test(url.protocol) === false ) { return false; }

    const response = await sendMessage({
        what: 'popupPanelData',
        origin: url.origin,
        hostname: tabURL.hostname,
    });
    if ( response instanceof Object === false ) { return false; }
    Object.assign(popupPanelData, response);

    renderAdminRules();

    renderFilteringMode(popupPanelData.level);
    if ( popupPanelData.disabledFeatures?.includes('filteringMode') !== true ) {
        modeControls.removeAttribute('aria-disabled');
    }

    const hostname = punycode.toUnicode(tabURL.hostname);
    const hostnameNode = qs$('#hostname');
    hostnameNode.title = hostname;
    const characters = Array.from(hostname);
    const truncated = characters.length > 30;
    hostnameNode.toggleAttribute('data-truncated', truncated);
    hostnameNode.firstElementChild.textContent = truncated
        ? `\u2026${characters.slice(-29).join('')}`
        : hostname;

    qs$('#gotoMatchedRules').disabled = !(
        popupPanelData.isSideloaded === true &&
        popupPanelData.developerMode &&
        typeof currentTab.id === 'number' &&
        isNaN(currentTab.id) === false
    );

    const isHTTP = url.protocol === 'http:' || url.protocol === 'https:';
    dom.cl.toggle(dom.root, 'isHTTP', isHTTP);

    return true;
}

async function tryInit() {
    try {
        if ( await init() ) { return; }
    } catch {
    } finally {
        dom.cl.remove(dom.body, 'loading');
    }
    dom.text('#hostname > bdi', i18n$('popupNoWebsite'));
    modeControls.setAttribute('aria-valuetext', i18n$('popupNoWebsite'));
}

tryInit();

/******************************************************************************/

