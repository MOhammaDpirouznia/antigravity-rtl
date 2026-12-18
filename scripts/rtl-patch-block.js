(function initAntigravityRtlPatch() {
    try {
        if (typeof process !== 'undefined' && process.isMainFrame === false) {
            return;
        }
        if (typeof window !== 'undefined' && window.top && window.self && window.top !== window.self) {
            return;
        }

        function getCustomCss() {
            try {
                if (typeof electron_1 !== 'undefined' && electron_1.ipcRenderer) {
                    const css = electron_1.ipcRenderer.sendSync('get-custom-rtl-css');
                    if (typeof css === 'string' && css.length > 0) {
                        return css;
                    }
                }
            } catch (err) {}
            return '';
        }

        function injectStyles() {
            if (typeof document === 'undefined') return;
            const head = document.head || document.documentElement;
            if (!head) return;

            let style = document.getElementById('antigravity-rtl-styles');
            if (!style) {
                style = document.createElement('style');
                style.id = 'antigravity-rtl-styles';
                const extraCss = getCustomCss();
                style.textContent = `
                /* Default smart bidi ONLY when explicit dir is not yet resolved */
                p:not([dir]), li:not([dir]), blockquote:not([dir]), dt:not([dir]), dd:not([dir]),
                h1:not([dir]), h2:not([dir]), h3:not([dir]), h4:not([dir]), h5:not([dir]), h6:not([dir]),
                [class*="prose"]:not([dir]), [class*="markdown"]:not([dir]) {
                    unicode-bidi: plaintext !important;
                    text-align: start !important;
                }

                /* Explicit resolved direction (isolate overrides plaintext so leading English words stay RTL!) */
                [dir="rtl"] {
                    text-align: right !important;
                    direction: rtl !important;
                    unicode-bidi: isolate !important;
                }
                [dir="ltr"] {
                    text-align: left !important;
                    direction: ltr !important;
                    unicode-bidi: isolate !important;
                }

                /* List & marker alignment */
                ol[dir="rtl"], ul[dir="rtl"] {
                    direction: rtl !important;
                    text-align: right !important;
                }
                ol[dir="ltr"], ul[dir="ltr"] {
                    direction: ltr !important;
                    text-align: left !important;
                }
                li[dir="rtl"] {
                    direction: rtl !important;
                    text-align: right !important;
                    unicode-bidi: isolate !important;
                }
                li[dir="rtl"]::marker {
                    unicode-bidi: isolate;
                }

                /* Preserve strict LTR for code, terminals, tables, and preformatted blocks */
                pre, code, kbd, samp,
                pre *, code *,
                [class*="code"], [class*="terminal"], [class*="syntax"],
                [class*="monaco"], [class*="xterm"],
                table, thead, tbody, th, td {
                    direction: ltr !important;
                    text-align: left !important;
                    unicode-bidi: isolate !important;
                }

                /* Chat input auto-direction (smooth typing for Persian, Arabic, and English) */
                textarea:not([dir]), input[type="text"]:not([dir]), input[type="search"]:not([dir]), [contenteditable="true"]:not([dir]) {
                    unicode-bidi: plaintext !important;
                    text-align: start !important;
                }
                textarea[dir="rtl"], input[dir="rtl"], [contenteditable="true"][dir="rtl"] {
                    direction: rtl !important;
                    text-align: right !important;
                    unicode-bidi: isolate !important;
                }
                textarea[dir="ltr"], input[dir="ltr"], [contenteditable="true"][dir="ltr"] {
                    direction: ltr !important;
                    text-align: left !important;
                    unicode-bidi: isolate !important;
                }

                /* Smooth line height for readability */
                p, li {
                    line-height: 1.8 !important;
                }

                #proxy-menu-container, #proxy-menu-container * {
                    -webkit-app-region: no-drag !important;
                    app-region: no-drag !important;
                }
                #proxy-menu-btn {
                    cursor: pointer !important;
                    pointer-events: auto !important;
                    -webkit-app-region: no-drag !important;
                    app-region: no-drag !important;
                    user-select: none !important;
                }
                #proxy-menu-btn * {
                    pointer-events: none !important;
                }
                #proxy-menu-dropdown, #proxy-menu-dropdown * {
                    -webkit-app-region: no-drag !important;
                    app-region: no-drag !important;
                    pointer-events: auto !important;
                }

                /* Custom font & user styling override */
                ` + extraCss + `
            `;
                head.appendChild(style);
            } else {
                if (head.lastElementChild !== style) {
                    head.appendChild(style);
                }
            }
        }

        // ====================================================================
        // Smart Context-Aware BiDi Engine (Solves leading-English RTL bug)
        // ====================================================================
        const RTL_CHAR_GLOBAL_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/g;
        const RTL_CHAR_SINGLE_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/;
        const LATIN_CHAR_GLOBAL_RE = /[A-Za-z]/g;
        const FIRST_STRONG_RE = /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF])|([A-Za-z])/;
        const RTL_WORD_GLOBAL_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]+/g;
        const RAW_TOKEN_RE = /[A-Za-z0-9_.\-/:]+/g;

        function isTechnicalToken(tok) {
            if (!tok || !/[A-Za-z]/.test(tok)) return false;
            // Hyphenated, snake_case, dotted, slashed, digits, or camel/Pascal/ALLCAPS acronyms
            if (/[_\-./:\d]/.test(tok)) return true;
            if (/[a-z][A-Z]/.test(tok)) return true;
            if (tok.length >= 2 && tok === tok.toUpperCase()) return true;
            return false;
        }

        function detectSmartDirectionFromText(proseText) {
            if (!proseText || typeof proseText !== 'string') return null;
            const trimmed = proseText.trim();
            if (!trimmed) return null;

            const rtlMatches = trimmed.match(RTL_CHAR_GLOBAL_RE);
            const rtlChars = rtlMatches ? rtlMatches.length : 0;
            if (rtlChars === 0) {
                const latinMatches = trimmed.match(LATIN_CHAR_GLOBAL_RE);
                return (latinMatches && latinMatches.length > 0) ? 'ltr' : null;
            }

            const latinMatches = trimmed.match(LATIN_CHAR_GLOBAL_RE);
            const latinChars = latinMatches ? latinMatches.length : 0;
            const rtlWordsMatches = trimmed.match(RTL_WORD_GLOBAL_RE);
            const rtlWords = rtlWordsMatches ? rtlWordsMatches.length : 0;

            // Count genuine English prose words (excluding technical identifiers like Auto-Provisioner, reseller_uid, v2rayN)
            const rawTokens = trimmed.match(RAW_TOKEN_RE) || [];
            let englishProseWords = 0;
            for (let i = 0; i < rawTokens.length; i++) {
                const tok = rawTokens[i];
                if (/[A-Za-z]/.test(tok) && !isTechnicalToken(tok)) {
                    englishProseWords++;
                }
            }

            const firstMatch = FIRST_STRONG_RE.exec(trimmed);
            const startsWithRtl = !!(firstMatch && firstMatch[1]);

            if (startsWithRtl) {
                // Only keep LTR if it's clearly an English sentence quoting 1 isolated RTL word
                if (rtlWords === 1 && englishProseWords >= 3 && latinChars > rtlChars * 2) {
                    return 'ltr';
                }
                return 'rtl';
            }

            // Sentence starts with LTR (e.g., "1. Auto-Provisioner هوشمند نمایندگان...")
            // Check if the sentence prose is actually RTL:
            if (rtlWords >= 2 && rtlChars >= latinChars * 0.45) {
                return 'rtl';
            }
            if (rtlWords >= 2 && englishProseWords <= 2) {
                return 'rtl';
            }
            if (rtlWords >= 3 && rtlWords >= englishProseWords) {
                return 'rtl';
            }
            if (rtlWords === 1 && englishProseWords === 0 && rtlChars >= 2 && latinChars <= 16) {
                return 'rtl';
            }
            // Trailing unquoted RTL phrase after a 1-2 word English title (e.g., "Google Antigravity جدید")
            if (rtlWords >= 1 && englishProseWords <= 2 && rtlChars >= 3) {
                const lastRtlIdx = Math.max(
                    trimmed.search(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF][^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]*$/)
                );
                const afterLastRtl = lastRtlIdx !== -1 ? trimmed.slice(lastRtlIdx) : '';
                const hasLatinAfter = /[A-Za-z]{2,}/.test(afterLastRtl);
                const isQuotedRtl = /["'«»`][^"'«»`]*[\u0600-\u06FF\u0590-\u05FF][^"'«»`]*["'«»`]/.test(trimmed);
                if (!hasLatinAfter && !isQuotedRtl) {
                    return 'rtl';
                }
            }

            return 'ltr';
        }

        function extractProseText(el) {
            let text = '';
            const SKIP_TAGS = { PRE: 1, CODE: 1, KBD: 1, SAMP: 1, SCRIPT: 1, STYLE: 1, UL: 1, OL: 1, BLOCKQUOTE: 1, P: 1, SVG: 1 };
            function walk(node) {
                for (let child = node.firstChild; child; child = child.nextSibling) {
                    if (child.nodeType === 3) {
                        text += child.nodeValue;
                    } else if (child.nodeType === 1) {
                        const tag = child.tagName;
                        if (SKIP_TAGS[tag]) continue;
                        const cls = typeof child.className === 'string' ? child.className : '';
                        if (cls && (cls.indexOf('monaco') !== -1 || cls.indexOf('xterm') !== -1 || cls.indexOf('terminal') !== -1)) {
                            continue;
                        }
                        walk(child);
                    }
                }
            }
            walk(el);
            return text;
        }

        function isInsideProtectedZone(el) {
            if (!el || !el.closest) return true;
            return !!(
                el.closest('#tweak-settings-pane') ||
                el.closest('#proxy-menu-container') ||
                el.closest('#proxy-menu-dropdown') ||
                el.closest('.monaco-editor') ||
                el.closest('[class*="terminal"]') ||
                el.closest('[class*="xterm"]') ||
                el.closest('pre') ||
                el.closest('code') ||
                el.closest('svg')
            );
        }

        function updateElementDirection(el) {
            if (!el || el.nodeType !== 1 || isInsideProtectedZone(el)) return;
            const curDir = el.getAttribute('dir');
            // Respect explicit directions set by the app itself EXCEPT 'auto' or ones we tagged
            if (curDir && curDir !== 'auto' && !el.hasAttribute('data-ag-smart-dir')) {
                return;
            }
            let prose = extractProseText(el);
            if (!prose.trim() && el.textContent) {
                // Fallback if all prose was inside nested <p> inside <li> or similar
                prose = el.textContent;
            }
            const dir = detectSmartDirectionFromText(prose);
            if (dir) {
                if (curDir !== dir) {
                    el.setAttribute('dir', dir);
                }
                if (el.getAttribute('data-ag-smart-dir') !== dir) {
                    el.setAttribute('data-ag-smart-dir', dir);
                }
            } else if (!curDir) {
                el.setAttribute('dir', 'auto');
            }
        }

        function syncListContainerDirection(listEl) {
            if (!listEl || listEl.nodeType !== 1 || isInsideProtectedZone(listEl)) return;
            const curDir = listEl.getAttribute('dir');
            if (curDir && curDir !== 'auto' && !listEl.hasAttribute('data-ag-smart-dir')) {
                return;
            }
            let rtlCount = 0;
            let ltrCount = 0;
            for (let child = listEl.firstElementChild; child; child = child.nextElementSibling) {
                if (child.tagName === 'LI') {
                    const d = child.getAttribute('dir');
                    if (d === 'rtl') rtlCount++;
                    else if (d === 'ltr') ltrCount++;
                }
            }
            if (rtlCount === 0 && ltrCount === 0) return;
            const targetDir = rtlCount >= ltrCount ? 'rtl' : 'ltr';
            if (curDir !== targetDir) {
                listEl.setAttribute('dir', targetDir);
            }
            if (listEl.getAttribute('data-ag-smart-dir') !== targetDir) {
                listEl.setAttribute('data-ag-smart-dir', targetDir);
            }
        }

        const BLOCK_DIR_SELECTOR = 'p, li, blockquote, dt, dd, h1, h2, h3, h4, h5, h6';

        function autoDir(node) {
            if (!node || node.nodeType !== 1) return;
            if (!sharedConfig.autoRtl) return;
            if (isInsideProtectedZone(node)) return;

            const tag = node.tagName ? node.tagName.toLowerCase() : '';
            if (tag === 'p' || tag === 'li' || tag === 'blockquote' || tag === 'dt' || tag === 'dd' || /^h[1-6]$/.test(tag)) {
                updateElementDirection(node);
                if (tag === 'li' && node.parentElement && (node.parentElement.tagName === 'UL' || node.parentElement.tagName === 'OL')) {
                    syncListContainerDirection(node.parentElement);
                }
            }
            if (node.querySelectorAll) {
                const targets = node.querySelectorAll(BLOCK_DIR_SELECTOR);
                const touchedLists = new Set();
                for (let i = 0; i < targets.length; i++) {
                    const el = targets[i];
                    updateElementDirection(el);
                    if (el.tagName === 'LI' && el.parentElement && (el.parentElement.tagName === 'UL' || el.parentElement.tagName === 'OL')) {
                        touchedLists.add(el.parentElement);
                    }
                }
                touchedLists.forEach(syncListContainerDirection);
            }
        }

        function clearSmartDirs() {
            if (typeof document === 'undefined') return;
            document.querySelectorAll('[data-ag-smart-dir]').forEach(el => {
                el.removeAttribute('data-ag-smart-dir');
                el.removeAttribute('dir');
            });
        }

        const I18N = {
            fa: {
                tabName: 'توییک',
                tweakTitle: 'توییک و شخصی‌سازی',
                tweakDesc: 'تنظیمات چیدمان راست‌چین، موتور هوشمند جملات ترکیبی، قلم، زبان و پروکسی آنتی‌گرویتی',
                langSection: '🌐 زبان رابط کاربری',
                layoutSection: '📐 چیدمان و جهت',
                mirrorLayout: 'چیدمان معکوس راست‌چین (سایدبار پروژه‌ها در سمت راست)',
                mirrorDesc: 'منوی پروژه‌ها در سمت راست، محیط ویرایشگر در وسط و پنل کمکی در چپ قرار می‌گیرد',
                autoRtl: 'راست‌چین‌سازی هوشمند متون و جملات ترکیبی (Smart BiDi)',
                autoRtlDesc: 'تشخیص هوشمند فارسی/عربی حتی زمانی که جمله با کلمات یا کد انگلیسی شروع شود',
                fontSection: '🔤 فونت و قلم محیط کاربری',
                fontDesc: 'قلم دلخواه را برای نمایش متون، گفتگوها و منوها انتخاب کنید',
                customFontPlaceholder: 'نام فونت دلخواه (مثلاً IRANSans یا Tahoma)...',
                applyFont: 'اعمال فونت',
                proxySection: '🛡️ پروکسی اختصاصی آنتی‌گرویتی',
                proxyDesc: 'مدیریت اتصال آنتی‌گرویتی به فیلترشکن بدون دستکاری سایر برنامه‌های ویندوز',
                proxyMode: 'حالت اتصال پروکسی:',
                modeAppOnly: 'فقط آنتی‌گرویتی (ایزوله)',
                modeFullDev: 'کامل (برنامه + ترمینال و Git)',
                modeDirect: 'اتصال مستقیم (بدون پروکسی)',
                proxyPort: 'پورت فیلترشکن:',
                autoDetectBtn: '🔍 شناسایی خودکار پورت فعال',
                detecting: 'در حال بررسی پورت‌ها...',
                detectSuccess: 'پورت فعال پیدا شد: ',
                detectFail: 'پروکسی فعالی یافت نشد!',
                customPortPlaceholder: 'پورت دلخواه...',
                setPort: 'ثبت پورت',
                restartBtn: '🔄 راه‌اندازی مجدد آنتی‌گرویتی',
                openSettingsTweak: '✨ تنظیمات و توییک',
                statusConnected: 'پروکسی متصل است',
                statusDirect: 'اتصال مستقیم',
                proxyBtnPrefix: 'پروکسی',
                titleMode: 'حالت پروکسی:',
                titlePorts: 'پورت‌های پیشنهادی:',
                customPortLabel: 'پورت دلخواه:'
            },
            en: {
                tabName: 'Tweak',
                tweakTitle: 'Antigravity Tweak & Customization',
                tweakDesc: 'Settings for Smart BiDi RTL layout, fonts, multi-language UI, and isolated proxy configuration',
                langSection: '🌐 Interface Language',
                layoutSection: '📐 Layout & Direction',
                mirrorLayout: 'Mirrored RTL Layout (Projects sidebar on right)',
                mirrorDesc: 'Places the Projects sidebar on the right and auxiliary pane on the left',
                autoRtl: 'Smart Context-Aware RTL (Smart BiDi)',
                autoRtlDesc: 'Detects Persian/Arabic direction even when a sentence starts with English terms',
                fontSection: '🔤 Interface Font',
                fontDesc: 'Choose your preferred font for conversations, UI, and menus',
                customFontPlaceholder: 'Custom font family name (e.g. Segoe UI, Tahoma)...',
                applyFont: 'Apply Font',
                proxySection: '🛡️ Antigravity Isolated Proxy',
                proxyDesc: 'Route Antigravity through your proxy without altering system-wide network settings',
                proxyMode: 'Proxy Connection Mode:',
                modeAppOnly: 'App Only (Isolated)',
                modeFullDev: 'Full Dev (App + Terminal & Git)',
                modeDirect: 'Direct Connection (No Proxy)',
                proxyPort: 'Proxy Port:',
                autoDetectBtn: '🔍 Auto-Detect Active Port',
                detecting: 'Scanning ports...',
                detectSuccess: 'Active port found: ',
                detectFail: 'No active proxy found!',
                customPortPlaceholder: 'Custom port...',
                setPort: 'Set Port',
                restartBtn: '🔄 Restart Antigravity',
                openSettingsTweak: '✨ Settings & Tweak',
                statusConnected: 'Proxy Connected',
                statusDirect: 'Direct Connection',
                proxyBtnPrefix: 'Proxy',
                titleMode: 'Proxy Mode:',
                titlePorts: 'Candidate Ports:',
                customPortLabel: 'Custom Port:'
            },
            ar: {
                tabName: 'تخصيص',
                tweakTitle: 'التعديلات والتخصيص',
                tweakDesc: 'إعدادات تخطيط RTL الذكي للجمل المختلطة، الخطوط، لغة الواجهة والبروكسي',
                langSection: '🌐 لغة الواجهة',
                layoutSection: '📐 المظهر وتخطيط الصفحة',
                mirrorLayout: 'تخطيط RTL معكوس (شريط المشاريع على اليمين)',
                mirrorDesc: 'يضع قائمة المشاريع على اليمين ومساحة العمل في المنتصف واللوحة المساعدة على اليسار',
                autoRtl: 'المحاذاة الذكية للنصوص والجمل المختلطة (Smart BiDi)',
                autoRtlDesc: 'تحديد اتجاه النصوص العربية والفارسية تلقائياً حتى لو بدأت الجملة بكلمة إنجليزية',
                fontSection: '🔤 خط الواجهة',
                fontDesc: 'اختر الخط المفضل لعرض النصوص والمحادثات والقوائم',
                customFontPlaceholder: 'اسم الخط المخصص (مثلاً Cairo أو Tahoma)...',
                applyFont: 'تطبيق الخط',
                proxySection: '🛡️ بروكسي Antigravity المخصص',
                proxyDesc: 'إدارة اتصال البروكسي الخاص بـ Antigravity دون التأثير على النظام',
                proxyMode: 'وضع الاتصال بالبروكسي:',
                modeAppOnly: 'التطبيق فقط (معزول)',
                modeFullDev: 'كامل (التطبيق + الطرفية و Git)',
                modeDirect: 'اتصال مباشر (بدون بروكسي)',
                proxyPort: 'منفذ البروكسي:',
                autoDetectBtn: '🔍 اكتشاف المنفذ النشط تلقائياً',
                detecting: 'جاري فحص المنافذ...',
                detectSuccess: 'تم العثور على منفذ نشط: ',
                detectFail: 'لم يتم العثور على بروكسي نشط!',
                customPortPlaceholder: 'منفذ مخصص...',
                setPort: 'تعيين المنفذ',
                restartBtn: '🔄 إعادة تشغيل Antigravity',
                openSettingsTweak: '✨ الإعدادات والتخصيص',
                statusConnected: 'متصل بالبروكسي',
                statusDirect: 'اتصال مباشر',
                proxyBtnPrefix: 'البروكسي',
                titleMode: 'وضع البروكسي:',
                titlePorts: 'المنافذ المقترحة:',
                customPortLabel: 'منفذ مخصص:'
            }
        };

        const UI_TRANSLATIONS = {
            'File': { fa: 'پرونده', ar: 'ملف' },
            'View': { fa: 'نمایش', ar: 'عرض' },
            'Window': { fa: 'پنجره', ar: 'نافذة' },
            'Help': { fa: 'راهنما', ar: 'مساعدة' },
            'Open IDE': { fa: 'محیط IDE', ar: 'بيئة IDE' },
            'Terminal': { fa: 'ترمینال', ar: 'الطرفية' },
            'Terminals': { fa: 'ترمینال‌ها', ar: 'الطرفيات' },
            'Project': { fa: 'پروژه', ar: 'مشروع' },
            'Projects': { fa: 'پروژه‌ها', ar: 'المشاريع' },
            'Conversations': { fa: 'گفتگوها', ar: 'المحادثات' },
            'Not in Project': { fa: 'خارج از پروژه', ar: 'خارج المشروع' },
            'Shortcuts': { fa: 'میانبرها', ar: 'اختصارات' },
            'Provide Feedback': { fa: 'ارسال بازخورد', ar: 'إرسال ملاحظات' },
            'Settings': { fa: 'تنظیمات', ar: 'الإعدادات' },
            'New Conversation': { fa: 'گفتگوی جدید', ar: 'محادثة جديدة' },
            '+ New Conversation': { fa: '+ گفتگوی جدید', ar: '+ محادثة جديدة' },
            'Conversation History': { fa: 'تاریخچه گفتگوها', ar: 'سجل المحادثات' },
            'Scheduled Tasks': { fa: 'کارهای زمان‌بندی شده', ar: 'المهام المجدولة' },
            'Automations': { fa: 'اتوماسیون‌ها', ar: 'الأتمتة' },
            'Plugins': { fa: 'افزونه‌ها', ar: 'الإضافات' },
            'Customizations': { fa: 'شخصی‌سازی‌ها', ar: 'التخصيصات' },
            'Search Across Conversations': { fa: 'جستجو در گفتگوها', ar: 'البحث في المحادثات' },
            'Show All': { fa: 'نمایش همه', ar: 'عرض الكل' },
            'General': { fa: 'عمومی', ar: 'عام' },
            'Application': { fa: 'برنامه', ar: 'التطبيق' },
            'Appearance': { fa: 'ظاهر', ar: 'المظهر' },
            'Models': { fa: 'مدل‌ها', ar: 'النماذج' },
            'Models & Usage': { fa: 'مدل‌ها و مصرف', ar: 'النماذج والاستخدام' },
            'Account': { fa: 'حساب کاربری', ar: 'الحساب' },
            'Billing': { fa: 'صورتحساب', ar: 'الفوترة' },
            'Browser': { fa: 'مرورگر', ar: 'المتصفح' },
            'Notifications': { fa: 'اعلان‌ها', ar: 'الإشعارات' },
            'Privacy': { fa: 'حریم خصوصی', ar: 'الخصوصية' },
            'Execution': { fa: 'اجرا', ar: 'التنفيذ' },
            'Queued Messages': { fa: 'پیام‌های در صف', ar: 'الرسائل في قائمة الانتظار' },
            'Configure agent execution, queued message delivery, and permissions.': {
                fa: 'پیکربندی اجرای هوش مصنوعی، تحویل پیام‌های در صف و دسترسی‌ها.',
                ar: 'تهيئة تنفيذ الوكيل، وتسليم الرسائل، والأذونات.'
            },
            'Configure when follow-up messages are sent.': {
                fa: 'تعیین زمان ارسال پیام‌های بعدی.',
                ar: 'تحديد متى يتم إرسال رسائل المتابعة.'
            },
            'Queue': { fa: 'صف', ar: 'قائمة الانتظار' },
            'Send Immediately': { fa: 'ارسال فوری', ar: 'إرسال فوراً' },
            'Keyboard shortcuts': { fa: 'میانبرهای صفحه‌کلید', ar: 'اختصارات لوحة المفاتيح' },
            'Global Permissions': { fa: 'دسترسی‌های کلی', ar: 'الأذونات العامة' },
            'Security Preset': { fa: 'پیش‌تنظیم امنیتی', ar: 'الإعداد المسبق للأمان' },
            'Controls the actions the agent can take.': {
                fa: 'کنترل اعمالی که ایجنت می‌تواند انجام دهد.',
                ar: 'التحكم في الإجراءات التي يمكن للوكيل اتخاذها.'
            },
            'Learn more about Turbo mode': {
                fa: 'اطلاعات بیشتر درباره حالت توربو',
                ar: 'تعرف على المزيد حول وضع Turbo'
            },
            'Turbo Mode': { fa: 'حالت توربو', ar: 'وضع Turbo' },
            'Tool Permissions': { fa: 'دسترسی ابزارها', ar: 'أذونات الأدوات' },
            'Modify permissions for file, terminal, and MCP tools.': {
                fa: 'ویرایش دسترسی‌ها برای ابزارهای فایل، ترمینال و MCP.',
                ar: 'تعديل أذونات الملفات والطرفية وأدوات MCP.'
            },
            'Open': { fa: 'باز کردن', ar: 'فتح' },
            'Agent Behavior': { fa: 'رفتار هوش مصنوعی', ar: 'سلوك الوكيل' },
            'Plan Review Policy': { fa: 'خط‌مشی بررسی برنامه', ar: 'سياسة مراجعة الخطة' },
            'Whether the agent asks you to review its documents.': {
                fa: 'آیا هوش مصنوعی برای بررسی مستندات درخواست تایید کند.',
                ar: 'ما إذا كان الوكيل يطلب منك مراجعة مستنداته.'
            },
            'Always Proceed': { fa: 'همیشه ادامه بده', ar: 'المتابعة دائماً' },
            'Network Permissions': { fa: 'دسترسی‌های شبکه', ar: 'أذونات الشبكة' },
            'Network Access Rules': { fa: 'قوانین دسترسی به شبکه', ar: 'قواعد الوصول إلى الشبكة' },
            'Configure allowed and denied URLs for reading.': {
                fa: 'تنظیم آدرس‌های مجاز و غیرمجاز وب برای خواندن.',
                ar: 'تكوين عناوين URL المسموح بها والمرفوضة للقراءة.'
            },
            'Terminal & Tooling Permissions': { fa: 'دسترسی‌های ترمینال و ابزارها', ar: 'أذونات الطرفية والأدوات' },
            'Commands Outside Sandbox': { fa: 'دستورات خارج از سندباکس', ar: 'الأوامر خارج البيئة المعزولة' },
            'Theme': { fa: 'پوسته', ar: 'السمة' },
            'Dark': { fa: 'تاریک', ar: 'داكن' },
            'Light': { fa: 'روشن', ar: 'فاتح' },
            'System': { fa: 'سیستم', ar: 'النظام' },
            'Font Size': { fa: 'اندازه فونت', ar: 'حجم الخط' },
            'Ask anything': { fa: 'هر سوالی دارید بپرسید...', ar: 'اسأل عن أي شيء...' },
            'Ask anything...': { fa: 'هر سوالی دارید بپرسید...', ar: 'اسأل عن أي شيء...' },
            'Send': { fa: 'ارسال', ar: 'إرسال' },
            'Stop': { fa: 'توقف', ar: 'إيقاف' },
            'Cancel': { fa: 'انصراف', ar: 'إلغاء' },
            'Save': { fa: 'ذخیره', ar: 'حفظ' },
            'Save Changes': { fa: 'ذخیره تغییرات', ar: 'حفظ التغييرات' },
            'Delete': { fa: 'حذف', ar: 'حذف' },
            'Close': { fa: 'بستن', ar: 'إغلاق' },
            'Accept': { fa: 'پذیرش', ar: 'قبول' },
            'Reject': { fa: 'رد کردن', ar: 'رفض' },
            'Proceed': { fa: 'ادامه', ar: 'متابعة' },
            'Retry': { fa: 'تلاش دوباره', ar: 'إعادة المحاولة' },
            'Undo': { fa: 'بازگردانی', ar: 'تراجع' },
            'Clear': { fa: 'پاک کردن', ar: 'مسح' },
            'Copy': { fa: 'کپی', ar: 'نسخ' },
            'Copied': { fa: 'کپی شد', ar: 'تم النسخ' },
            'Search': { fa: 'جستجو', ar: 'بحث' },
            'Search...': { fa: 'جستجو...', ar: 'بحث...' },
            'Dismiss': { fa: 'بستن', ar: 'تجاهل' }
        };

        function applyUiTranslations(root) {
            if (typeof document === 'undefined') return;
            const lang = sharedConfig.language || 'fa';
            const targetRoot = root || document.body;
            if (!targetRoot) return;

            if (lang === 'en') {
                const elementsWithOrig = targetRoot.querySelectorAll('[data-ag-orig-text]');
                elementsWithOrig.forEach(el => {
                    const orig = el.getAttribute('data-ag-orig-text');
                    if (orig !== null) {
                        if (el.childNodes.length === 1 && el.childNodes[0].nodeType === 3) {
                            el.childNodes[0].nodeValue = orig;
                        } else {
                            el.textContent = orig;
                        }
                        el.removeAttribute('data-ag-orig-text');
                    }
                });
                const phElements = targetRoot.querySelectorAll('[data-ag-orig-ph]');
                phElements.forEach(el => {
                    el.placeholder = el.getAttribute('data-ag-orig-ph');
                    el.removeAttribute('data-ag-orig-ph');
                });
                return;
            }

            const walker = document.createTreeWalker(
                targetRoot,
                NodeFilter.SHOW_TEXT,
                {
                    acceptNode(node) {
                        const parent = node.parentElement;
                        if (!parent) return NodeFilter.FILTER_REJECT;
                        const tag = parent.tagName.toLowerCase();
                        if (tag === 'script' || tag === 'style' || tag === 'pre' || tag === 'code') {
                            return NodeFilter.FILTER_REJECT;
                        }
                        if (parent.closest('#tweak-settings-pane') || parent.closest('#proxy-menu-container') || parent.closest('#proxy-menu-dropdown')) {
                            return NodeFilter.FILTER_REJECT;
                        }
                        if (parent.closest('.monaco-editor') || parent.closest('[class*="terminal"]') || parent.closest('[class*="xterm"]')) {
                            return NodeFilter.FILTER_REJECT;
                        }
                        const text = node.nodeValue.trim();
                        if (!text || text.length < 2) return NodeFilter.FILTER_SKIP;
                        return NodeFilter.FILTER_ACCEPT;
                    }
                }
            );

            const textNodes = [];
            let currentNode;
            while (currentNode = walker.nextNode()) {
                textNodes.push(currentNode);
            }

            for (const node of textNodes) {
                const text = node.nodeValue.trim();
                const trans = UI_TRANSLATIONS[text] && UI_TRANSLATIONS[text][lang];
                if (trans) {
                    const parent = node.parentElement;
                    if (parent && !parent.hasAttribute('data-ag-orig-text')) {
                        parent.setAttribute('data-ag-orig-text', text);
                    }
                    node.nodeValue = node.nodeValue.replace(text, trans);
                }
            }

            const inputs = targetRoot.querySelectorAll('input[placeholder], textarea[placeholder]');
            inputs.forEach(inp => {
                if (inp.closest('#tweak-settings-pane') || inp.closest('#proxy-menu-container') || inp.closest('#proxy-menu-dropdown')) return;
                const ph = inp.placeholder ? inp.placeholder.trim() : '';
                const trans = UI_TRANSLATIONS[ph] && UI_TRANSLATIONS[ph][lang];
                if (trans) {
                    if (!inp.hasAttribute('data-ag-orig-ph')) {
                        inp.setAttribute('data-ag-orig-ph', ph);
                    }
                    inp.placeholder = trans;
                }
            });
        }

        function generateCustomRtlCss(fontFamily, mirrorLayout) {
            const font = fontFamily || 'Cairo';
            let css = '/* Antigravity Tweak - Custom RTL & Font Styling */\n';
            css += '\n@font-face {\n    font-family: \'Vazirmatn\';\n    src: url(\'../fonts/Vazirmatn.ttf\') format(\'truetype\');\n    font-weight: normal;\n    font-style: normal;\n    font-display: swap;\n}\n';
            css += '@font-face {\n    font-family: \'Cairo\';\n    src: url(\'../fonts/Cairo.ttf\') format(\'truetype\');\n    font-weight: normal;\n    font-style: normal;\n    font-display: swap;\n}\n';
            css += '@font-face {\n    font-family: \'Lalezar\';\n    src: url(\'../fonts/Lalezar.ttf\') format(\'truetype\');\n    font-weight: normal;\n    font-style: normal;\n    font-display: swap;\n}\n';
            css += '@font-face {\n    font-family: \'Sahel\';\n    src: url(\'../fonts/Sahel.ttf\') format(\'truetype\');\n    font-weight: normal;\n    font-style: normal;\n    font-display: swap;\n}\n';
            css += '@font-face {\n    font-family: \'Shabnam\';\n    src: url(\'../fonts/Shabnam.ttf\') format(\'truetype\');\n    font-weight: normal;\n    font-style: normal;\n    font-display: swap;\n}\n';

            css += '\n:root, :host, html, body {\n';
            css += '    --vscode-font-family: \'' + font + '\', \'Cairo\', \'Vazirmatn\', -apple-system, BlinkMacSystemFont, \'Segoe UI\', Tahoma, sans-serif !important;\n';
            css += '    --font-sans: \'' + font + '\', \'Cairo\', \'Vazirmatn\', -apple-system, BlinkMacSystemFont, \'Segoe UI\', Tahoma, sans-serif !important;\n';
            css += '    --default-font-family: \'' + font + '\', \'Cairo\', \'Vazirmatn\', -apple-system, BlinkMacSystemFont, \'Segoe UI\', Tahoma, sans-serif !important;\n';
            css += '    font-family: \'' + font + '\', \'Cairo\', \'Vazirmatn\', -apple-system, BlinkMacSystemFont, \'Segoe UI\', Tahoma, sans-serif !important;\n';
            css += '}\n';
            css += 'body, p, li, blockquote, span, div, a, label, button, input, textarea,\n';
            css += '[class*="message"], [class*="content"], [class*="prose"], [class*="bubble"],\n';
            css += 'h1, h2, h3, h4, h5, h6 {\n';
            css += '    font-family: \'' + font + '\', \'Cairo\', \'Vazirmatn\', -apple-system, BlinkMacSystemFont, \'Segoe UI\', Tahoma, sans-serif !important;\n';
            css += '}\n';
            css += 'pre, code, kbd, samp,\n';
            css += 'pre *, code *,\n';
            css += '[class*="code"], [class*="terminal"], [class*="syntax"],\n';
            css += '[class*="monaco"], [class*="xterm"] {\n';
            css += '    font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace) !important;\n';
            css += '}\n';

            if (mirrorLayout) {
                css += '\n/* Mirrored RTL Layout (keeps Windows caption buttons protected on right) */\n';
                css += '.flex-1.flex.min-h-0.relative > .relative.flex.w-full.h-full.outline-none {\n    flex-direction: row-reverse !important;\n}\n';
                css += '.relative.z-0.flex-1.flex.min-h-0.h-full > .relative.flex.w-full.h-full.outline-none {\n    flex-direction: row-reverse !important;\n}\n';
                css += '.flex-1.flex.min-h-0.relative > .absolute.left-0.top-0 {\n    left: auto !important;\n    right: 0 !important;\n}\n';
                css += '.flex-1.flex.min-h-0.relative > .absolute.right-0.top-0:not(:has([aria-label="Close"])):not(:has([aria-label="Minimize"])) {\n    right: auto !important;\n    left: 0 !important;\n}\n';
            }

            return css;
        }

        async function applyDynamicFont(fontName) {
            if (typeof document === 'undefined') return;
            const targetFont = fontName || 'Cairo';
            if (targetFont !== 'System' && !document.getElementById('font-face-' + targetFont)) {
                try {
                    if (typeof electron_1 !== 'undefined' && electron_1.ipcRenderer) {
                        const b64 = await electron_1.ipcRenderer.invoke('get-font-base64', targetFont);
                        if (b64) {
                            const ffStyle = document.createElement('style');
                            ffStyle.id = 'font-face-' + targetFont;
                            ffStyle.textContent = '@font-face { font-family: \'' + targetFont + '\'; src: url(\'data:font/truetype;base64,' + b64 + '\') format(\'truetype\'); font-weight: normal; font-style: normal; font-display: swap; }';
                            document.head.appendChild(ffStyle);
                        }
                    }
                } catch (e) {
                    console.error('Failed to load font:', targetFont, e);
                }
            }
            if (typeof document === 'undefined') return;
            let fontStyle = document.getElementById('antigravity-custom-font-style');
            if (!fontStyle) {
                fontStyle = document.createElement('style');
                fontStyle.id = 'antigravity-custom-font-style';
                document.head.appendChild(fontStyle);
            }
            const font = targetFont === 'System'
                ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, sans-serif'
                : '\'' + targetFont + '\', \'Cairo\', \'Vazirmatn\', -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, sans-serif';
            fontStyle.textContent = '\n                :root, :host, html, body {\n                    --vscode-font-family: ' + font + ' !important;\n                    --font-sans: ' + font + ' !important;\n                    --default-font-family: ' + font + ' !important;\n                    font-family: ' + font + ' !important;\n                }\n                body, p, li, blockquote, span, div, a, label, button, input, textarea,\n                [class*="message"], [class*="content"], [class*="prose"], [class*="bubble"],\n                h1, h2, h3, h4, h5, h6 {\n                    font-family: ' + font + ' !important;\n                }\n                pre, code, kbd, samp,\n                pre *, code *,\n                [class*="code"], [class*="terminal"], [class*="syntax"],\n                [class*="monaco"], [class*="xterm"] {\n                    font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace) !important;\n                }\n            ';
        }

        function applyDynamicLayout(isMirrored) {
            if (typeof document === 'undefined') return;
            let mirrorStyle = document.getElementById('antigravity-custom-mirror-style');
            if (!mirrorStyle) {
                mirrorStyle = document.createElement('style');
                mirrorStyle.id = 'antigravity-custom-mirror-style';
                document.head.appendChild(mirrorStyle);
            }
            if (isMirrored) {
                mirrorStyle.textContent = '\n                    .flex-1.flex.min-h-0.relative > .relative.flex.w-full.h-full.outline-none {\n                        flex-direction: row-reverse !important;\n                    }\n                    .relative.z-0.flex-1.flex.min-h-0.h-full > .relative.flex.w-full.h-full.outline-none {\n                        flex-direction: row-reverse !important;\n                    }\n                    .flex-1.flex.min-h-0.relative > .absolute.left-0.top-0 {\n                        left: auto !important;\n                        right: 0 !important;\n                    }\n                    .flex-1.flex.min-h-0.relative > .absolute.right-0.top-0:not(:has([aria-label="Close"])):not(:has([aria-label="Minimize"])) {\n                        right: auto !important;\n                        left: 0 !important;\n                    }\n                ';
            } else {
                mirrorStyle.textContent = '\n                    .flex-1.flex.min-h-0.relative > .relative.flex.w-full.h-full.outline-none {\n                        flex-direction: row !important;\n                    }\n                    .relative.z-0.flex-1.flex.min-h-0.h-full > .relative.flex.w-full.h-full.outline-none {\n                        flex-direction: row !important;\n                    }\n                ';
            }
        }

        async function persistConfigAndCss(cfg) {
            if (typeof electron_1 !== 'undefined' && electron_1.ipcRenderer) {
                try {
                    await electron_1.ipcRenderer.invoke('proxy:set-config', cfg);
                } catch (e) {}
                try {
                    const css = generateCustomRtlCss(cfg.fontFamily, cfg.mirrorLayout);
                    await electron_1.ipcRenderer.invoke('save-custom-rtl-css', css);
                } catch (e) {}
            }
        }

        // Shared reactive configuration
        let sharedConfig = {
            language: 'fa',
            mirrorLayout: true,
            autoRtl: true,
            fontFamily: 'Cairo',
            enabled: true,
            mode: 'app_only',
            port: 10808,
            host: '127.0.0.1'
        };

        try {
            if (typeof electron_1 !== 'undefined' && electron_1.ipcRenderer) {
                const initial = electron_1.ipcRenderer.sendSync('proxy:get-config-sync');
                if (initial && typeof initial === 'object') {
                    sharedConfig = Object.assign({}, sharedConfig, initial);
                }
            }
        } catch (e) {}

        let updateProxyMenuUi = () => {};
        let updateTweakUi = () => {};

        function onConfigChanged(newCfg) {
            const oldLang = sharedConfig.language;
            sharedConfig = Object.assign({}, sharedConfig, newCfg);
            persistConfigAndCss(sharedConfig);
            if (newCfg.language && newCfg.language !== oldLang) {
                const targetLang = sharedConfig.language;
                sharedConfig.language = 'en';
                applyUiTranslations(document.body);
                sharedConfig.language = targetLang;
                applyUiTranslations(document.body);
            }
            if ('autoRtl' in newCfg) {
                if (sharedConfig.autoRtl) {
                    if (document.body) autoDir(document.body);
                } else {
                    clearSmartDirs();
                }
            }
            try { updateProxyMenuUi(); } catch (e) {}
            try { updateTweakUi(); } catch (e) {}
        }

        function findSettingsModalElements() {
            let dialog = document.querySelector('.settings-modal-container');
            if (!dialog) {
                const dialogs = document.querySelectorAll('[role="dialog"], .fixed.inset-0');
                for (let i = 0; i < dialogs.length; i++) {
                    const txt = dialogs[i].textContent || '';
                    if ((txt.indexOf('General') !== -1 || txt.indexOf('عمومی') !== -1 || txt.indexOf('عام') !== -1) &&
                        (txt.indexOf('Appearance') !== -1 || txt.indexOf('ظاهر') !== -1 || txt.indexOf('Models') !== -1 || txt.indexOf('مدل‌ها') !== -1)) {
                        dialog = dialogs[i];
                        break;
                    }
                }
            }
            if (!dialog) return null;

            let navGroup = dialog.querySelector('[class*="flex-col"][class*="gap-0.5"]') ||
                           dialog.querySelector('.flex-1.flex.flex-col.gap-1.py-3.overflow-y-auto > div');
            if (!navGroup) {
                const btns = dialog.querySelectorAll('button');
                for (let i = 0; i < btns.length; i++) {
                    const t = (btns[i].textContent || '').trim();
                    if (t === 'General' || t === 'عمومی' || t === 'عام' || t === 'Appearance' || t === 'ظاهر') {
                        navGroup = btns[i].parentElement;
                        break;
                    }
                }
            }
            if (!navGroup) return null;

            let container = dialog.querySelector('.relative.flex.w-full.h-full.outline-none');
            if (!container) {
                let p = navGroup.parentElement;
                while (p && p !== dialog) {
                    if (p.children.length >= 2 && getComputedStyle(p).display.indexOf('flex') !== -1 && getComputedStyle(p).flexDirection === 'row') {
                        container = p;
                        break;
                    }
                    p = p.parentElement;
                }
            }
            if (!container || container.children.length < 2) return null;

            return { dialog, navGroup, container, origRightPane: container.children[1] };
        }

        function initAntigravitySettingsTweak() {
            function injectTweakTab() {
                if (typeof document === 'undefined') return;
                if (document.getElementById('settings-tab-tweak')) {
                    return;
                }

                const found = findSettingsModalElements();
                if (!found) return;
                const { navGroup, container, origRightPane } = found;

                let tweakPane = document.getElementById('tweak-settings-pane');
                if (!tweakPane) {
                    tweakPane = document.createElement('div');
                    tweakPane.id = 'tweak-settings-pane';
                    tweakPane.className = 'flex-1 h-full overflow-y-auto p-6 space-y-6';
                    tweakPane.style.display = 'none';
                    container.appendChild(tweakPane);
                }

                const curLang = sharedConfig.language || 'fa';
                const curDict = I18N[curLang] || I18N.fa;

                const tweakBtn = document.createElement('button');
                tweakBtn.id = 'settings-tab-tweak';
                tweakBtn.className = 'flex items-center gap-1.5 group mx-2 px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none hover:bg-sidebar-muted';
                tweakBtn.innerHTML = '<span class="text-sm transition-colors select-none truncate flex-1 text-secondary-foreground group-hover:text-foreground">✨ ' + curDict.tabName + '</span>';
                navGroup.appendChild(tweakBtn);

                function render() {
                    const lang = sharedConfig.language || 'fa';
                    const dict = I18N[lang] || I18N.fa;
                    const isRtl = lang === 'fa' || lang === 'ar';
                    tweakPane.dir = isRtl ? 'rtl' : 'ltr';
                    tweakPane.style.textAlign = isRtl ? 'right' : 'left';

                    tweakBtn.innerHTML = '<span class="text-sm transition-colors select-none truncate flex-1 ' +
                        (tweakPane.style.display !== 'none' ? 'text-foreground font-semibold' : 'text-secondary-foreground group-hover:text-foreground') +
                        '">✨ ' + dict.tabName + '</span>';

                    const fonts = [
                        { id: 'Cairo', label: 'Cairo (کایرو)' },
                        { id: 'Vazirmatn', label: 'Vazirmatn (وزیرمتن)' },
                        { id: 'Lalezar', label: 'Lalezar (لاله‌زار)' },
                        { id: 'Sahel', label: 'Sahel (ساحل)' },
                        { id: 'Shabnam', label: 'Shabnam (شبنم)' },
                        { id: 'System', label: 'System (سیستم)' }
                    ];

                    const quickPorts = [
                        { port: 10808, label: '10808 (v2rayN)' },
                        { port: 12334, label: '12334 (Hiddify)' },
                        { port: 7890, label: '7890 (Clash)' },
                        { port: 10809, label: '10809 (v2ray Alt)' }
                    ];

                    let h = '';
                    // Header
                    h += '<div class="border-b pb-4 flex items-center justify-between">';
                    h += '  <div>';
                    h += '    <h2 class="text-xl font-bold flex items-center gap-2">✨ ' + dict.tweakTitle + '</h2>';
                    h += '    <p class="text-xs text-muted-foreground mt-1">' + dict.tweakDesc + '</p>';
                    h += '  </div>';
                    h += '  <span class="text-xs px-2.5 py-1 rounded-full border bg-secondary/50 font-mono">v2.0.0</span>';
                    h += '</div>';

                    // Section 1: Language
                    h += '<div class="p-4 rounded-xl border bg-card text-card-foreground shadow-sm space-y-3">';
                    h += '  <div class="flex items-center justify-between">';
                    h += '    <h3 class="font-semibold text-sm flex items-center gap-2">' + dict.langSection + '</h3>';
                    h += '    <span class="text-xs text-muted-foreground">' + (lang === 'fa' ? 'فارسی' : lang === 'ar' ? 'العربية' : 'English') + '</span>';
                    h += '  </div>';
                    h += '  <div class="flex gap-2">';
                    h += '    <button data-lang="fa" class="px-3.5 py-1.5 text-xs rounded-lg border font-medium cursor-pointer transition-all ' + (lang === 'fa' ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/60 hover:bg-secondary text-secondary-foreground') + '">🇮🇷 فارسی</button>';
                    h += '    <button data-lang="en" class="px-3.5 py-1.5 text-xs rounded-lg border font-medium cursor-pointer transition-all ' + (lang === 'en' ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/60 hover:bg-secondary text-secondary-foreground') + '">🇬🇧 English</button>';
                    h += '    <button data-lang="ar" class="px-3.5 py-1.5 text-xs rounded-lg border font-medium cursor-pointer transition-all ' + (lang === 'ar' ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/60 hover:bg-secondary text-secondary-foreground') + '">🇸🇦 العربية</button>';
                    h += '  </div>';
                    h += '</div>';

                    // Section 2: Layout & Direction
                    h += '<div class="p-4 rounded-xl border bg-card text-card-foreground shadow-sm space-y-4">';
                    h += '  <h3 class="font-semibold text-sm flex items-center gap-2">' + dict.layoutSection + '</h3>';
                    h += '  <div class="flex items-start gap-3 p-3 rounded-lg border bg-secondary/20">';
                    h += '    <input type="checkbox" id="tweak-mirror-checkbox" class="mt-1 cursor-pointer w-4 h-4 rounded" ' + (sharedConfig.mirrorLayout ? 'checked' : '') + ' />';
                    h += '    <label for="tweak-mirror-checkbox" class="cursor-pointer space-y-0.5">';
                    h += '      <div class="text-sm font-medium">' + dict.mirrorLayout + '</div>';
                    h += '      <div class="text-xs text-muted-foreground">' + dict.mirrorDesc + '</div>';
                    h += '    </label>';
                    h += '  </div>';
                    h += '  <div class="flex items-start gap-3 p-3 rounded-lg border bg-secondary/20">';
                    h += '    <input type="checkbox" id="tweak-autorotl-checkbox" class="mt-1 cursor-pointer w-4 h-4 rounded" ' + (sharedConfig.autoRtl ? 'checked' : '') + ' />';
                    h += '    <label for="tweak-autorotl-checkbox" class="cursor-pointer space-y-0.5">';
                    h += '      <div class="text-sm font-medium">' + dict.autoRtl + '</div>';
                    h += '      <div class="text-xs text-muted-foreground">' + dict.autoRtlDesc + '</div>';
                    h += '    </label>';
                    h += '  </div>';
                    h += '</div>';

                    // Section 3: Fonts
                    h += '<div class="p-4 rounded-xl border bg-card text-card-foreground shadow-sm space-y-3">';
                    h += '  <div class="flex items-center justify-between">';
                    h += '    <h3 class="font-semibold text-sm flex items-center gap-2">' + dict.fontSection + '</h3>';
                    h += '    <span class="text-xs text-muted-foreground font-mono">' + sharedConfig.fontFamily + '</span>';
                    h += '  </div>';
                    h += '  <p class="text-xs text-muted-foreground">' + dict.fontDesc + '</p>';
                    h += '  <div class="flex flex-wrap gap-2">';
                    fonts.forEach(f => {
                        const isSelected = sharedConfig.fontFamily.toLowerCase() === f.id.toLowerCase();
                        h += '    <button data-font="' + f.id + '" class="px-3 py-1.5 text-xs rounded-lg border font-medium cursor-pointer transition-all ' + (isSelected ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/60 hover:bg-secondary text-secondary-foreground') + '">' + f.label + '</button>';
                    });
                    h += '  </div>';
                    h += '  <div class="flex gap-2 pt-1">';
                    h += '    <input type="text" id="tweak-custom-font-input" placeholder="' + dict.customFontPlaceholder + '" class="flex-1 px-3 py-1.5 text-xs rounded-lg border bg-background text-foreground outline-none focus:border-primary" />';
                    h += '    <button id="tweak-custom-font-btn" class="px-4 py-1.5 text-xs rounded-lg border font-medium bg-secondary hover:bg-secondary/80 cursor-pointer">' + dict.applyFont + '</button>';
                    h += '  </div>';
                    h += '</div>';

                    // Section 4: Proxy
                    h += '<div class="p-4 rounded-xl border bg-card text-card-foreground shadow-sm space-y-4">';
                    h += '  <div class="flex items-center justify-between">';
                    h += '    <h3 class="font-semibold text-sm flex items-center gap-2">' + dict.proxySection + '</h3>';
                    h += '    <div class="flex items-center gap-1.5 text-xs font-medium">';
                    h += '      <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:' + (sharedConfig.mode !== 'disabled' ? '#22c55e' : '#9ca3af') + ';"></span>';
                    h += '      <span>' + (sharedConfig.mode !== 'disabled' ? dict.statusConnected + ' (' + sharedConfig.port + ')' : dict.statusDirect) + '</span>';
                    h += '    </div>';
                    h += '  </div>';
                    h += '  <p class="text-xs text-muted-foreground">' + dict.proxyDesc + '</p>';

                    // Modes
                    h += '  <div>';
                    h += '    <div class="text-xs font-semibold mb-2 text-muted-foreground">' + dict.proxyMode + '</div>';
                    h += '    <div class="grid grid-cols-3 gap-2">';
                    h += '      <button data-mode="app_only" class="px-3 py-2 text-xs rounded-lg border font-medium cursor-pointer transition-all flex flex-col items-center gap-1 ' + (sharedConfig.mode === 'app_only' ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/60 hover:bg-secondary text-secondary-foreground') + '"><span>🔒 ' + dict.modeAppOnly + '</span></button>';
                    h += '      <button data-mode="full_dev" class="px-3 py-2 text-xs rounded-lg border font-medium cursor-pointer transition-all flex flex-col items-center gap-1 ' + (sharedConfig.mode === 'full_dev' ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/60 hover:bg-secondary text-secondary-foreground') + '"><span>🌐 ' + dict.modeFullDev + '</span></button>';
                    h += '      <button data-mode="disabled" class="px-3 py-2 text-xs rounded-lg border font-medium cursor-pointer transition-all flex flex-col items-center gap-1 ' + (sharedConfig.mode === 'disabled' ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/60 hover:bg-secondary text-secondary-foreground') + '"><span>⚡ ' + dict.modeDirect + '</span></button>';
                    h += '    </div>';
                    h += '  </div>';

                    // Quick Ports
                    h += '  <div>';
                    h += '    <div class="text-xs font-semibold mb-2 text-muted-foreground">' + dict.proxyPort + '</div>';
                    h += '    <div class="grid grid-cols-4 gap-2 mb-2">';
                    quickPorts.forEach(qp => {
                        const isPort = Number(sharedConfig.port) === qp.port;
                        h += '      <button data-port="' + qp.port + '" class="px-2.5 py-1.5 text-xs rounded-lg border font-medium cursor-pointer transition-all text-center ' + (isPort ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-secondary/60 hover:bg-secondary text-secondary-foreground') + '">' + qp.label + '</button>';
                    });
                    h += '    </div>';
                    h += '    <div class="flex gap-2">';
                    h += '      <input type="number" id="tweak-custom-port-input" placeholder="' + dict.customPortPlaceholder + '" value="' + sharedConfig.port + '" class="w-32 px-3 py-1.5 text-xs rounded-lg border bg-background text-foreground outline-none focus:border-primary" />';
                    h += '      <button id="tweak-custom-port-btn" class="px-4 py-1.5 text-xs rounded-lg border font-medium bg-secondary hover:bg-secondary/80 cursor-pointer">' + dict.setPort + '</button>';
                    h += '      <button id="tweak-auto-detect-btn" class="flex-1 px-3 py-1.5 text-xs rounded-lg border font-medium bg-secondary hover:bg-secondary/80 cursor-pointer flex items-center justify-center gap-1.5">' + dict.autoDetectBtn + '</button>';
                    h += '    </div>';
                    h += '    <div id="tweak-detect-feedback" class="text-xs mt-1.5 font-medium hidden"></div>';
                    h += '  </div>';

                    // Restart button
                    h += '  <div class="pt-2 border-t flex justify-end">';
                    h += '    <button id="tweak-restart-btn" class="px-4 py-2 text-xs rounded-lg border font-semibold bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/20 cursor-pointer flex items-center gap-2">' + dict.restartBtn + '</button>';
                    h += '  </div>';
                    h += '</div>';

                    tweakPane.innerHTML = h;

                    tweakPane.querySelectorAll('[data-lang]').forEach(b => {
                        b.onclick = () => {
                            const newLang = b.getAttribute('data-lang');
                            sharedConfig.language = newLang;
                            onConfigChanged({ language: newLang });
                        };
                    });

                    const mirrorCb = document.getElementById('tweak-mirror-checkbox');
                    if (mirrorCb) {
                        mirrorCb.onchange = () => {
                            sharedConfig.mirrorLayout = mirrorCb.checked;
                            applyDynamicLayout(mirrorCb.checked);
                            onConfigChanged({ mirrorLayout: mirrorCb.checked });
                        };
                    }

                    const autoRtlCb = document.getElementById('tweak-autorotl-checkbox');
                    if (autoRtlCb) {
                        autoRtlCb.onchange = () => {
                            sharedConfig.autoRtl = autoRtlCb.checked;
                            onConfigChanged({ autoRtl: autoRtlCb.checked });
                        };
                    }

                    tweakPane.querySelectorAll('[data-font]').forEach(b => {
                        b.onclick = () => {
                            const fontId = b.getAttribute('data-font');
                            sharedConfig.fontFamily = fontId;
                            applyDynamicFont(fontId);
                            onConfigChanged({ fontFamily: fontId });
                        };
                    });

                    const customFontBtn = document.getElementById('tweak-custom-font-btn');
                    const customFontInp = document.getElementById('tweak-custom-font-input');
                    if (customFontBtn && customFontInp) {
                        customFontBtn.onclick = () => {
                            if (customFontInp.value.trim()) {
                                const fName = customFontInp.value.trim();
                                sharedConfig.fontFamily = fName;
                                applyDynamicFont(fName);
                                onConfigChanged({ fontFamily: fName });
                            }
                        };
                    }

                    tweakPane.querySelectorAll('[data-mode]').forEach(b => {
                        b.onclick = () => {
                            const mode = b.getAttribute('data-mode');
                            sharedConfig.mode = mode;
                            sharedConfig.enabled = (mode !== 'disabled');
                            onConfigChanged({ mode, enabled: sharedConfig.enabled });
                        };
                    });

                    tweakPane.querySelectorAll('[data-port]').forEach(b => {
                        b.onclick = () => {
                            const port = Number(b.getAttribute('data-port'));
                            sharedConfig.port = port;
                            onConfigChanged({ port });
                        };
                    });

                    const customPortBtn = document.getElementById('tweak-custom-port-btn');
                    const customPortInp = document.getElementById('tweak-custom-port-input');
                    if (customPortBtn && customPortInp) {
                        customPortBtn.onclick = () => {
                            const val = Number(customPortInp.value);
                            if (val > 0 && val < 65536) {
                                sharedConfig.port = val;
                                onConfigChanged({ port: val });
                            }
                        };
                    }

                    const autoDetectBtn = document.getElementById('tweak-auto-detect-btn');
                    const feedback = document.getElementById('tweak-detect-feedback');
                    if (autoDetectBtn && feedback) {
                        autoDetectBtn.onclick = async () => {
                            feedback.className = 'text-xs mt-1.5 font-medium text-muted-foreground';
                            feedback.textContent = dict.detecting;
                            feedback.classList.remove('hidden');
                            try {
                                if (typeof electron_1 !== 'undefined' && electron_1.ipcRenderer) {
                                    const detected = await electron_1.ipcRenderer.invoke('proxy:auto-detect');
                                    if (detected) {
                                        sharedConfig.port = detected;
                                        feedback.className = 'text-xs mt-1.5 font-medium text-emerald-500';
                                        feedback.textContent = dict.detectSuccess + detected;
                                        onConfigChanged({ port: detected });
                                    } else {
                                        feedback.className = 'text-xs mt-1.5 font-medium text-rose-500';
                                        feedback.textContent = dict.detectFail;
                                    }
                                }
                            } catch (e) {
                                feedback.className = 'text-xs mt-1.5 font-medium text-rose-500';
                                feedback.textContent = dict.detectFail;
                            }
                        };
                    }

                    const restartBtn = document.getElementById('tweak-restart-btn');
                    if (restartBtn) {
                        restartBtn.onclick = () => {
                            if (typeof electron_1 !== 'undefined' && electron_1.ipcRenderer) {
                                electron_1.ipcRenderer.invoke('proxy:relaunch');
                            }
                        };
                    }
                }

                tweakBtn.onclick = () => {
                    navGroup.querySelectorAll('button').forEach(b => {
                        b.classList.remove('bg-sidebar-secondary');
                        b.querySelector('span')?.classList.remove('text-foreground', 'font-semibold');
                        b.querySelector('span')?.classList.add('text-secondary-foreground');
                    });
                    tweakBtn.classList.add('bg-sidebar-secondary');
                    if (origRightPane) origRightPane.style.display = 'none';
                    tweakPane.style.display = 'block';
                    render();
                };

                navGroup.querySelectorAll('button').forEach(b => {
                    if (b !== tweakBtn) {
                        b.addEventListener('click', () => {
                            if (tweakPane.style.display !== 'none') {
                                tweakBtn.classList.remove('bg-sidebar-secondary');
                                tweakPane.style.display = 'none';
                                if (origRightPane) origRightPane.style.display = '';
                                const lang = sharedConfig.language || 'fa';
                                const dict = I18N[lang] || I18N.fa;
                                tweakBtn.innerHTML = '<span class="text-sm transition-colors select-none truncate flex-1 text-secondary-foreground group-hover:text-foreground">✨ ' + dict.tabName + '</span>';
                            }
                        });
                    }
                });

                updateTweakUi = () => {
                    if (tweakPane.style.display !== 'none') {
                        render();
                    } else if (tweakBtn) {
                        const lang = sharedConfig.language || 'fa';
                        const dict = I18N[lang] || I18N.fa;
                        tweakBtn.innerHTML = '<span class="text-sm transition-colors select-none truncate flex-1 text-secondary-foreground group-hover:text-foreground">✨ ' + dict.tabName + '</span>';
                    }
                };
            }

            return { inject: injectTweakTab, update: () => updateTweakUi() };
        }

        function findTopBarContainer() {
            const titleMenuBar = document.querySelector('[data-testid="title-menu-bar"]');
            if (titleMenuBar) return { bar: titleMenuBar, isLogin: false };

            // Antigravity v2.41.3 unified header: locate the top-left button cluster
            const allButtons = document.querySelectorAll('button, [role="button"]');
            let topLeftCluster = null;
            for (let i = 0; i < allButtons.length; i++) {
                const btn = allButtons[i];
                if (btn.id === 'proxy-menu-btn') continue;
                const r = btn.getBoundingClientRect();
                if (r.width > 0 && r.height > 0 && r.top >= 0 && r.top <= 36 && r.left >= 0 && r.left <= 320 && r.height <= 42) {
                    const p = btn.parentElement;
                    if (p && p.id !== 'proxy-menu-container' && p.id !== 'proxy-login-bar') {
                        const pr = p.getBoundingClientRect();
                        const cs = getComputedStyle(p);
                        if (cs.display.indexOf('flex') !== -1 && pr.height <= 56 && pr.top <= 16 && pr.width < 460) {
                            topLeftCluster = p;
                            break;
                        }
                    }
                }
            }
            if (topLeftCluster) return { bar: topLeftCluster, isLogin: false };

            const fallbackBar = document.querySelector('.absolute.left-0.top-0 > div');
            if (fallbackBar) {
                const fr = fallbackBar.getBoundingClientRect();
                if (fr.height > 0 && fr.height <= 64) {
                    return { bar: fallbackBar, isLogin: false };
                }
            }

            return null;
        }

        function initAntigravityProxyMenu() {
            try {
                let showCustomPortInput = false;
                let notificationMsg = null;

                function injectProxyMenu() {
                    if (typeof document === 'undefined') return;
                    const foundBar = findTopBarContainer();
                    let targetBar = foundBar ? foundBar.bar : null;
                    let isLoginScreen = false;

                    if (!targetBar) {
                        if (!document.body) return;
                        const hasMainUi = !!document.querySelector('[data-testid="settings-button"], nav, aside');
                        let loginBar = document.getElementById('proxy-login-bar');
                        if (!loginBar) {
                            loginBar = document.createElement('div');
                            loginBar.id = 'proxy-login-bar';
                            document.body.appendChild(loginBar);
                        }
                        loginBar.style.cssText = [
                            'position: fixed',
                            'top: 8px',
                            'left: ' + (hasMainUi ? '185px' : '14px'),
                            'z-index: 999999',
                            'display: flex',
                            'align-items: center',
                            'gap: 8px',
                            '-webkit-app-region: no-drag',
                            'app-region: no-drag'
                        ].join(';');
                        targetBar = loginBar;
                        isLoginScreen = !hasMainUi;
                    } else {
                        const oldLoginBar = document.getElementById('proxy-login-bar');
                        if (oldLoginBar) oldLoginBar.remove();
                    }

                    const existing = document.getElementById('proxy-menu-container');
                    if (existing) {
                        existing.style.webkitAppRegion = 'no-drag';
                        existing.style.appRegion = 'no-drag';
                        existing.style.pointerEvents = 'auto';
                        if (existing.parentElement !== targetBar) {
                            targetBar.appendChild(existing);
                        }
                        const existingBtn = document.getElementById('proxy-menu-btn');
                        if (existingBtn) {
                            existingBtn.style.webkitAppRegion = 'no-drag';
                            existingBtn.style.appRegion = 'no-drag';
                            existingBtn.style.pointerEvents = 'auto';
                            if (isLoginScreen) {
                                existingBtn.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
                                existingBtn.style.border = '1px solid rgba(255, 255, 255, 0.15)';
                                existingBtn.style.backdropFilter = 'blur(12px)';
                                existingBtn.style.webkitBackdropFilter = 'blur(12px)';
                                existingBtn.style.boxShadow = '0 4px 12px rgba(0,0,0,0.25)';
                            } else {
                                existingBtn.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
                                existingBtn.style.border = '1px solid rgba(255, 255, 255, 0.08)';
                                existingBtn.style.backdropFilter = 'none';
                                existingBtn.style.boxShadow = 'none';
                            }
                        }
                        return;
                    }

                    const container = document.createElement('div');
                    container.id = 'proxy-menu-container';
                    container.style.cssText = 'position: relative; display: inline-flex; align-items: center; margin: 0 4px; z-index: 99999; -webkit-app-region: no-drag !important; app-region: no-drag !important; pointer-events: auto !important;';

                    const btn = document.createElement('button');
                    btn.id = 'proxy-menu-btn';
                    btn.type = 'button';
                    btn.style.cssText = [
                        'font-size: 11px',
                        'font-weight: 500',
                        'padding: 3px 8px',
                        'border-radius: 6px',
                        'cursor: pointer',
                        'display: inline-flex',
                        'align-items: center',
                        'gap: 6px',
                        'transition: all 0.15s ease',
                        'border: 1px solid rgba(255, 255, 255, 0.08)',
                        'color: inherit',
                        'outline: none',
                        'user-select: none',
                        'background: rgba(255, 255, 255, 0.04)',
                        '-webkit-app-region: no-drag !important',
                        'app-region: no-drag !important',
                        'pointer-events: auto !important'
                    ].join(';');

                    if (isLoginScreen) {
                        btn.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
                        btn.style.border = '1px solid rgba(255, 255, 255, 0.15)';
                        btn.style.backdropFilter = 'blur(12px)';
                        btn.style.webkitBackdropFilter = 'blur(12px)';
                        btn.style.boxShadow = '0 4px 12px rgba(0,0,0,0.25)';
                    }

                    let dropdown = document.getElementById('proxy-menu-dropdown');
                    if (!dropdown) {
                        dropdown = document.createElement('div');
                        dropdown.id = 'proxy-menu-dropdown';
                        document.body.appendChild(dropdown);
                    }
                    dropdown.style.cssText = [
                        'position: fixed !important',
                        'min-width: 280px',
                        'background: #18181b',
                        'color: #f4f4f5',
                        'border: 1px solid rgba(255, 255, 255, 0.1)',
                        'border-radius: 8px',
                        'box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
                        'padding: 6px',
                        'display: none',
                        'flex-direction: column',
                        'z-index: 10000000 !important',
                        'font-family: inherit',
                        '-webkit-app-region: no-drag !important',
                        'app-region: no-drag !important',
                        'pointer-events: auto !important'
                    ].join(';');

                    container.appendChild(btn);

                    function updateBtn() {
                        const lang = sharedConfig.language || 'fa';
                        const dict = I18N[lang] || I18N.fa;
                        const isEnabled = sharedConfig.enabled && sharedConfig.mode !== 'disabled';
                        const dotColor = isEnabled ? '#22c55e' : '#9ca3af';
                        const label = isEnabled
                            ? dict.proxyBtnPrefix + ' (' + sharedConfig.port + ')'
                            : dict.proxyBtnPrefix + ' (' + dict.statusDirect + ')';
                        btn.innerHTML = '<span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:' + dotColor + '; box-shadow: 0 0 6px ' + dotColor + ';"></span><span>' + label + '</span><span style="font-size:9px; opacity:0.6;">▼</span>';
                    }

                    updateBtn();

                    function renderDropdown() {
                        const lang = sharedConfig.language || 'fa';
                        const dict = I18N[lang] || I18N.fa;
                        const isRtl = lang === 'fa' || lang === 'ar';
                        dropdown.dir = isRtl ? 'rtl' : 'ltr';
                        dropdown.style.textAlign = isRtl ? 'right' : 'left';

                        const isEnabled = sharedConfig.enabled && sharedConfig.mode !== 'disabled';
                        let html = '';

                        if (notificationMsg) {
                            html += '<div style="background: rgba(34, 197, 94, 0.15); border: 1px solid rgba(34, 197, 94, 0.3); color: #4ade80; padding: 6px 10px; border-radius: 6px; font-size: 11px; margin-bottom: 6px; text-align: center;">';
                            html += notificationMsg;
                            html += '</div>';
                        }

                        html += '<div style="padding: 6px 8px; font-size: 11px; font-weight: 600; color: #a1a1aa; border-bottom: 1px solid rgba(255,255,255,0.08); margin-bottom: 4px; display: flex; align-items: center; justify-content: space-between;">';
                        html += '  <span>' + (isEnabled ? '● ' + dict.statusConnected : '○ ' + dict.statusDirect) + '</span>';
                        html += '  <span style="font-family: monospace; font-size: 10px; color: #e4e4e7;">' + sharedConfig.port + '</span>';
                        html += '</div>';

                        html += '<div style="padding: 4px 8px 2px; font-size: 10px; font-weight: 600; color: #71717a; text-transform: uppercase;">' + dict.titleMode + '</div>';

                        const modes = [
                            { key: 'app_only', icon: '🔒', title: dict.modeAppOnly },
                            { key: 'full_dev', icon: '🌐', title: dict.modeFullDev },
                            { key: 'disabled', icon: '⚡', title: dict.modeDirect }
                        ];

                        modes.forEach(m => {
                            const active = (m.key === 'disabled' && !isEnabled) || (isEnabled && sharedConfig.mode === m.key);
                            html += '<div class="px-item" data-action="mode" data-mode="' + m.key + '" style="padding: 6px 8px; border-radius: 5px; cursor: pointer; display: flex; align-items: center; justify-content: space-between; font-size: 12px; margin: 1px 0; background: ' + (active ? 'rgba(255,255,255,0.1)' : 'transparent') + ';">';
                            html += '  <div style="display: flex; align-items: center; gap: 8px;">';
                            html += '    <span>' + m.icon + '</span>';
                            html += '    <span style="' + (active ? 'font-weight: 600; color: #fff;' : 'color: #d4d4d8;') + '">' + m.title + '</span>';
                            html += '  </div>';
                            if (active) html += '<span style="color: #22c55e; font-weight: bold;">✓</span>';
                            html += '</div>';
                        });

                        html += '<div style="height: 1px; background: rgba(255,255,255,0.08); margin: 4px 0;"></div>';
                        html += '<div style="padding: 4px 8px 2px; font-size: 10px; font-weight: 600; color: #71717a; text-transform: uppercase;">' + dict.titlePorts + '</div>';

                        const candidatePorts = [
                            { port: 10808, desc: 'v2rayN' },
                            { port: 12334, desc: 'Hiddify' },
                            { port: 7890, desc: 'Clash' },
                            { port: 10809, desc: 'v2ray Alt' }
                        ];

                        html += '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px 6px;">';
                        candidatePorts.forEach(cp => {
                            const active = isEnabled && Number(sharedConfig.port) === cp.port;
                            html += '<div class="px-item" data-action="port" data-port="' + cp.port + '" style="padding: 5px 8px; border-radius: 5px; cursor: pointer; font-size: 11px; display: flex; align-items: center; justify-content: space-between; border: 1px solid ' + (active ? '#22c55e' : 'rgba(255,255,255,0.08)') + '; background: ' + (active ? 'rgba(34, 197, 94, 0.15)' : 'rgba(255,255,255,0.03)') + ';">';
                            html += '  <span style="font-family: monospace; font-weight: 600;">' + cp.port + '</span>';
                            html += '  <span style="font-size: 10px; opacity: 0.7;">' + cp.desc + '</span>';
                            html += '</div>';
                        });
                        html += '</div>';

                        if (showCustomPortInput) {
                            html += '<div style="padding: 6px 8px; display: flex; align-items: center; gap: 6px;">';
                            html += '  <input type="number" id="px-custom-port-input" value="' + sharedConfig.port + '" placeholder="' + dict.customPortPlaceholder + '" style="flex: 1; background: #27272a; border: 1px solid rgba(255,255,255,0.2); border-radius: 5px; padding: 4px 8px; color: #fff; font-size: 11px; outline: none;" />';
                            html += '  <button data-action="save-custom-port" style="background: #22c55e; color: #000; border: none; padding: 4px 10px; border-radius: 5px; cursor: pointer; font-size: 11px; font-weight: 600;">' + dict.setPort + '</button>';
                            html += '  <button data-action="cancel-custom-port" style="background: transparent; color: #a1a1aa; border: none; padding: 4px; cursor: pointer; font-size: 11px;">✕</button>';
                            html += '</div>';
                        } else {
                            html += '<div class="px-item" data-action="toggle-custom-port" style="padding: 5px 8px; border-radius: 5px; cursor: pointer; font-size: 11px; color: #a1a1aa; margin: 2px 6px;">';
                            html += '  <span>✏️ ' + dict.customPortLabel + ' ' + sharedConfig.port + '</span>';
                            html += '</div>';
                        }

                        html += '<div style="height: 1px; background: rgba(255,255,255,0.08); margin: 6px 4px;"></div>';
                        html += '<div class="px-item" data-action="auto-detect" style="padding: 6px 10px; border-radius: 5px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-size: 12px;">';
                        html += '  <span>🔍</span><span>' + dict.autoDetectBtn + '</span>';
                        html += '</div>';
                        html += '<div class="px-item" data-action="open-tweak" style="padding: 6px 10px; border-radius: 5px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-size: 12px; color: #38bdf8;">';
                        html += '  <span>✨</span><span>' + dict.openSettingsTweak + '</span>';
                        html += '</div>';
                        html += '<div class="px-item" data-action="restart" style="padding: 6px 10px; border-radius: 5px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-size: 12px; color: #f87171; background: rgba(239,68,68,0.08); margin-top: 4px;">';
                        html += '  <span>🔄</span><span style="font-weight: 600;">' + dict.restartBtn + '</span>';
                        html += '</div>';

                        dropdown.innerHTML = html;

                        dropdown.querySelectorAll('[data-action]').forEach(el => {
                            el.onclick = async (e) => {
                                e.stopPropagation();
                                const action = el.getAttribute('data-action');
                                if (action === 'mode') {
                                    const newMode = el.getAttribute('data-mode');
                                    sharedConfig.mode = newMode;
                                    sharedConfig.enabled = (newMode !== 'disabled');
                                    onConfigChanged({ mode: newMode, enabled: sharedConfig.enabled });
                                    notificationMsg = dict.proxyMode + ' ' + (newMode === 'app_only' ? dict.modeAppOnly : newMode === 'full_dev' ? dict.modeFullDev : dict.modeDirect);
                                    updateBtn();
                                    renderDropdown();
                                } else if (action === 'port') {
                                    const newPort = Number(el.getAttribute('data-port'));
                                    sharedConfig.port = newPort;
                                    onConfigChanged({ port: newPort });
                                    notificationMsg = dict.proxyPort + ' ' + newPort;
                                    updateBtn();
                                    renderDropdown();
                                } else if (action === 'toggle-custom-port') {
                                    showCustomPortInput = true;
                                    renderDropdown();
                                    setTimeout(() => {
                                        const inp = document.getElementById('px-custom-port-input');
                                        if (inp) { inp.focus(); inp.select(); }
                                    }, 50);
                                } else if (action === 'cancel-custom-port') {
                                    showCustomPortInput = false;
                                    renderDropdown();
                                } else if (action === 'save-custom-port') {
                                    const inp = document.getElementById('px-custom-port-input');
                                    if (inp && inp.value) {
                                        const val = Number(inp.value);
                                        if (val > 0 && val < 65536) {
                                            sharedConfig.port = val;
                                            onConfigChanged({ port: val });
                                            notificationMsg = dict.proxyPort + ' ' + val;
                                            showCustomPortInput = false;
                                            updateBtn();
                                            renderDropdown();
                                        }
                                    }
                                } else if (action === 'auto-detect') {
                                    notificationMsg = dict.detecting;
                                    renderDropdown();
                                    try {
                                        if (typeof electron_1 !== 'undefined' && electron_1.ipcRenderer) {
                                            const detected = await electron_1.ipcRenderer.invoke('proxy:auto-detect');
                                            if (detected) {
                                                sharedConfig.port = detected;
                                                onConfigChanged({ port: detected });
                                                notificationMsg = dict.detectSuccess + detected;
                                                updateBtn();
                                            } else {
                                                notificationMsg = dict.detectFail;
                                            }
                                        }
                                    } catch (err) {
                                        notificationMsg = dict.detectFail;
                                    }
                                    renderDropdown();
                                } else if (action === 'open-tweak') {
                                    dropdown.style.display = 'none';
                                    const sBtn = document.querySelector('[data-testid="settings-button"]') ||
                                                 Array.from(document.querySelectorAll('button')).find(b => /Settings|تنظیمات|الإعدادات/.test(b.textContent || ''));
                                    if (sBtn) sBtn.click();
                                    setTimeout(() => {
                                        const tTab = document.getElementById('settings-tab-tweak');
                                        if (tTab) tTab.click();
                                    }, 250);
                                } else if (action === 'restart') {
                                    if (typeof electron_1 !== 'undefined' && electron_1.ipcRenderer) {
                                        electron_1.ipcRenderer.invoke('proxy:relaunch');
                                    }
                                }
                            };
                        });
                    }

                    function toggleProxyDropdown(e) {
                        if (e) {
                            e.preventDefault();
                            e.stopPropagation();
                        }
                        const isHidden = dropdown.style.display === 'none' || !dropdown.style.display;
                        if (isHidden) {
                            renderDropdown();
                            const rect = btn.getBoundingClientRect();
                            dropdown.style.top = (rect.bottom + 4) + 'px';
                            dropdown.style.left = Math.max(10, Math.min(window.innerWidth - 300, rect.left)) + 'px';
                            dropdown.style.right = 'auto';
                            dropdown.style.display = 'flex';
                        } else {
                            dropdown.style.display = 'none';
                        }
                    }
                    btn.addEventListener('mousedown', (e) => e.stopPropagation());
                    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
                    btn.addEventListener('click', toggleProxyDropdown);

                    document.addEventListener('click', (e) => {
                        if (!container.contains(e.target) && !dropdown.contains(e.target)) {
                            dropdown.style.display = 'none';
                        }
                    });

                    targetBar.appendChild(container);
                }

                updateProxyMenuUi = () => {
                    injectProxyMenu();
                    const btn = document.getElementById('proxy-menu-btn');
                    if (btn) {
                        const lang = sharedConfig.language || 'fa';
                        const dict = I18N[lang] || I18N.fa;
                        const isEnabled = sharedConfig.enabled && sharedConfig.mode !== 'disabled';
                        const dotColor = isEnabled ? '#22c55e' : '#9ca3af';
                        const label = isEnabled
                            ? dict.proxyBtnPrefix + ' (' + sharedConfig.port + ')'
                            : dict.proxyBtnPrefix + ' (' + dict.statusDirect + ')';
                        btn.innerHTML = '<span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:' + dotColor + '; box-shadow: 0 0 6px ' + dotColor + ';"></span><span>' + label + '</span><span style="font-size:9px; opacity:0.6;">▼</span>';
                    }
                };

                return { inject: injectProxyMenu, update: updateProxyMenuUi };
            } catch (e) {
                console.error('Antigravity Proxy menu error:', e);
                return { inject: () => {}, update: () => {} };
            }
        }

        function run() {
            injectStyles();
            // Install sash mouse drag fix for mirrored layout
            try {
                const sashFix = `(${function() {
                    try {
                        const listenerMap = new Map();
                        const origAdd = window.addEventListener;
                        const origRemove = window.removeEventListener;

                        let activeStartX = null;
                        window.addEventListener('mousedown', (e) => {
                            activeStartX = e.clientX;
                        }, true);
                        window.addEventListener('mouseup', () => {
                            activeStartX = null;
                        }, true);
                        window.addEventListener('pointerup', () => {
                            activeStartX = null;
                        }, true);

                        window.addEventListener = function(type, listener, options) {
                            if (type === 'mousemove' && typeof listener === 'function') {
                                const str = listener.toString();
                                if (str.includes('buttons===0') && (str.includes('B-p') || str.includes('hpb'))) {
                                    const wrapped = function(event) {
                                        const sash = document.querySelector('[data-testid*="sash"]');
                                        const sashParent = sash?.closest('.relative.flex.w-full.h-full.outline-none');
                                        const isMirrored = sashParent ? getComputedStyle(sashParent).flexDirection === 'row-reverse' : false;

                                        if (!isMirrored || activeStartX === null || event.buttons === 0) {
                                            if (event.buttons === 0) activeStartX = null;
                                            return listener.call(this, event);
                                        }
                                        const realX = event.clientX;
                                        const virtualX = activeStartX - (realX - activeStartX);
                                        const proxyEvent = new Proxy(event, {
                                            get(target, prop) {
                                                if (prop === 'clientX') return virtualX;
                                                const val = target[prop];
                                                return typeof val === 'function' ? val.bind(target) : val;
                                            }
                                        });
                                        return listener.call(this, proxyEvent);
                                    };
                                    listenerMap.set(listener, wrapped);
                                    return origAdd.call(this, type, wrapped, options);
                                }
                            }
                            return origAdd.call(this, type, listener, options);
                        };

                        window.removeEventListener = function(type, listener, options) {
                            if (type === 'mousemove' && listenerMap.has(listener)) {
                                const wrapped = listenerMap.get(listener);
                                listenerMap.delete(listener);
                                return origRemove.call(this, type, wrapped, options);
                            }
                            return origRemove.call(this, type, listener, options);
                        };
                    } catch (e) {}
                }.toString()})()`;
                if (typeof electron_1 !== 'undefined' && electron_1.webFrame) {
                    electron_1.webFrame.executeJavaScript(sashFix);
                }
            } catch (err) {}

            if (document.body) {
                autoDir(document.body);
                applyUiTranslations(document.body);
            }

            // Live smart direction on user typing in chat/search inputs
            document.addEventListener('input', (e) => {
                if (!sharedConfig.autoRtl) return;
                const el = e.target;
                if (!el || el.nodeType !== 1 || isInsideProtectedZone(el)) return;
                const tag = el.tagName;
                if (tag === 'TEXTAREA' || (tag === 'INPUT' && (!el.type || el.type === 'text' || el.type === 'search')) || el.isContentEditable) {
                    const text = tag === 'TEXTAREA' || tag === 'INPUT' ? el.value : el.textContent;
                    const dir = detectSmartDirectionFromText(text);
                    if (dir) {
                        if (el.getAttribute('dir') !== dir) el.setAttribute('dir', dir);
                    } else if (el.hasAttribute('dir')) {
                        el.removeAttribute('dir');
                    }
                }
            }, true);

            const proxyMenu = initAntigravityProxyMenu();
            proxyMenu.inject();

            const settingsTweak = initAntigravitySettingsTweak();
            settingsTweak.inject();

            applyDynamicFont(sharedConfig.fontFamily || 'Cairo');
            applyDynamicLayout(sharedConfig.mirrorLayout);

            let isPatchingDom = false;
            let translateDebounceTimer = null;

            function debouncedTranslate() {
                if (translateDebounceTimer) clearTimeout(translateDebounceTimer);
                translateDebounceTimer = setTimeout(() => {
                    if (isPatchingDom) return;
                    try {
                        isPatchingDom = true;
                        applyUiTranslations(document.body);
                    } catch (e) {}
                    finally {
                        setTimeout(() => { isPatchingDom = false; }, 100);
                    }
                }, 200);
            }

            debouncedTranslate();

            const observer = new MutationObserver((mutations) => {
                if (isPatchingDom) return;

                let hasNewNodes = false;
                const blocksToReeval = new Set();

                for (const mutation of mutations) {
                    if (mutation.type === 'characterData') {
                        const parentEl = mutation.target && mutation.target.parentElement;
                        if (parentEl && parentEl.closest) {
                            const blk = parentEl.closest(BLOCK_DIR_SELECTOR);
                            if (blk) blocksToReeval.add(blk);
                        }
                        continue;
                    }
                    for (const added of mutation.addedNodes) {
                        if (added.nodeType === 1) {
                            hasNewNodes = true;
                            autoDir(added);
                            if (added.closest) {
                                const blk = added.closest(BLOCK_DIR_SELECTOR);
                                if (blk) blocksToReeval.add(blk);
                            }
                        } else if (added.nodeType === 3 && mutation.target && mutation.target.nodeType === 1) {
                            const blk = mutation.target.closest ? mutation.target.closest(BLOCK_DIR_SELECTOR) : null;
                            if (blk) blocksToReeval.add(blk);
                        }
                    }
                }

                if (sharedConfig.autoRtl && blocksToReeval.size > 0) {
                    const lists = new Set();
                    blocksToReeval.forEach(blk => {
                        updateElementDirection(blk);
                        if (blk.tagName === 'LI' && blk.parentElement && (blk.parentElement.tagName === 'UL' || blk.parentElement.tagName === 'OL')) {
                            lists.add(blk.parentElement);
                        }
                    });
                    lists.forEach(syncListContainerDirection);
                }

                if (hasNewNodes) {
                    proxyMenu.inject();
                    settingsTweak.inject();
                    debouncedTranslate();
                }
            });

            const target = document.body || document.documentElement;
            if (target) {
                observer.observe(target, { childList: true, subtree: true, characterData: true });
            }

            setInterval(() => {
                try {
                    proxyMenu.inject();
                    settingsTweak.inject();
                    if (sharedConfig.autoRtl && document.body) {
                        autoDir(document.body);
                    }
                } catch (e) {}
            }, 1500);
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', run);
        } else {
            run();
        }
    } catch (e) {
        console.error('Antigravity Tweak patch error:', e);
    }
})();
