/*******************************************************************************

    uBlock Origin Lite - a comprehensive, MV3-compliant content blocker
    Copyright (C) 2025-present Raymond Hill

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

/* global chrome */

(api => {
    if ( typeof api === 'object' ) { return; }
    self.cssAPI = {
        insert(css, immediate = false) {
            if ( immediate ) {
                const sheet = new CSSStyleSheet();
                sheet.replaceSync(css);
                document.adoptedStyleSheets.push(sheet);
            }
            // Messaging may not be available, i.e. in a user script world
            // configured without messaging: this must not throw, or the
            // caller will not run the rest of its code.
            try {
                chrome.runtime.sendMessage({
                    what: 'insertCSS',
                    css,
                }).catch(( ) => {
                });
            } catch {
            }
        },
    };
})(self.cssAPI);
