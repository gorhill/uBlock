/*******************************************************************************

    uBlock Origin - a comprehensive, efficient content blocker
    Copyright (C) 2014-2015 The uBlock Origin authors
    Copyright (C) 2014-present Raymond Hill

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

// For background page

/******************************************************************************/

const browser = globalThis.browser ?? globalThis.chrome;
const { browserAction, action, runtime } = browser;
const actionAPI = browserAction ?? action;

// To ensure we always use a good tab id
const toTabId = tabId =>
    typeof tabId !== 'number' || isNaN(tabId) ? 0 : tabId;

/******************************************************************************/

const safeAction = {};
const noopAsyncFunc = async ( ) => { };

if ( actionAPI?.setTitle ) {
    safeAction.setTitle = async (...args) => {
        try { await actionAPI.setTitle(...args); } catch { }
    };
} else {
    safeAction.setTitle = noopAsyncFunc;
}

// Not supported on Firefox for Android
const hasToolbarIcon = Boolean(actionAPI?.setIcon);

if ( hasToolbarIcon ) {
    safeAction.setBadgeTextColor = async (...args) => {
        try { await actionAPI.setBadgeTextColor(...args); } catch {
            void runtime.lastError;
        }
    };
    safeAction.setBadgeBackgroundColor = async (...args) => {
        try { await actionAPI.setBadgeBackgroundColor(...args); } catch {
            void runtime.lastError;
        }
    };
    safeAction.setBadgeText = async (...args) => {
        try { await actionAPI.setBadgeText(...args); } catch {
            void runtime.lastError;
        }
    };
    safeAction.setIcon = async (...args) => {
        try { await actionAPI.setIcon(...args); } catch {
            void runtime.lastError;
        }
    };
} else {
    safeAction.setBadgeTextColor = noopAsyncFunc;
    safeAction.setBadgeBackgroundColor = noopAsyncFunc;
    safeAction.setBadgeText = noopAsyncFunc;
    safeAction.setIcon = noopAsyncFunc;
}

vAPI.browserAction = safeAction;

/******************************************************************************/

const { titleTemplate, icons } = (( ) => {
    const manifest = runtime.getManifest();
    const actionProp = browserAction ? 'browser_action' : 'action';
    const title = manifest[actionProp].default_title;
    const icons = [];
    if ( hasToolbarIcon ) {
        const origin = runtime.getURL('');
        const icon = manifest[actionProp].default_icon;
        icons[0] = structuredClone(icon);
        icons[1] = structuredClone(icon);
        for ( const [ key, path ] of Object.entries(icons[0]) ) {
            icons[0][key] = path.replace(origin, '').replace('.png', '-off.png')
            ;
        }
        for ( const [ key, path ] of Object.entries(icons[1]) ) {
            icons[1][key] = path.replace(origin, '');
        }
    }
    return { titleTemplate: `${title} ({badge})`, icons };
})();

safeAction.setBadgeBackgroundColor({ color: '#666666' });
safeAction.setBadgeTextColor({ color: '#FFFFFF' });

// parts: bit 0 = icon
//        bit 1 = badge text
//        bit 2 = badge color
//        bit 3 = hide badge

vAPI.setIcon = async function(tabId, details) {
    if ( hasToolbarIcon === false ) { return; }

    tabId = toTabId(tabId);
    if ( tabId === 0 ) { return; }

    const { parts = 0b0001, state, badge, color } = details;

    if ( (parts & 0b0001) !== 0 ) {
        safeAction.setIcon({ tabId, path: icons[state] });
    }
    if ( (parts & 0b0010) !== 0 ) {
        safeAction.setBadgeText({ tabId,
            text: (parts & 0b1000) === 0 ? badge : ''
        });
    }
    if ( (parts & 0b0100) !== 0 ) {
        safeAction.setBadgeBackgroundColor({ tabId, color });
    }

    // Insert the badge text in the title if:
    // - the platform does not support browserAction.setIcon(); OR
    // - the rendering of the badge is disabled
    const title = titleTemplate.replace('{badge}',
        state === 1 ? (badge !== '' ? badge : '0') : 'off'
    );
    safeAction.setTitle({ tabId, title });

    vAPI.contextMenu?.onMustUpdate(tabId);
};

vAPI.setDefaultIcon = function(flavor, text) {
    if ( hasToolbarIcon === false ) { return; }
    if ( typeof flavor === 'string' ) {
        const paths = structuredClone(icons[1]);
        if ( flavor !== '' ) {
            const origin = runtime.getURL('');
            for ( const [ key, path ] of Object.entries(paths) ) {
                paths[key] = path.replace(origin, '')
                    .replace('.png', `${flavor}.png`);
            }
        }
        safeAction.setIcon({ path: paths });
    }
    if ( typeof text === 'string' ) {
        safeAction.setBadgeText({ text });
        safeAction.setBadgeBackgroundColor({
            color: text === '!' ? '#FC0' : '#666'
        });
    }
};

vAPI.setDefaultIcon('-loading', '');

/******************************************************************************/

actionAPI?.onClicked.addListener(tab => {
    vAPI.tabs.open({ select: true,
        url: `popup-fenix.html?tabId=${tab.id}&intab=1`,
    });
});
