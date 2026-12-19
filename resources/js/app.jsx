import '../css/app.css';
import './bootstrap';

import { createInertiaApp } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';
import '../css/AdminTable.css';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';
const exactTitlePrefix = 'exact:';

const applyBritishDateLocale = () => {
    document.documentElement.lang = 'en-GB';
    document.querySelectorAll('input[type="date"]').forEach((input) => {
        input.setAttribute('lang', 'en-GB');
    });
};

applyBritishDateLocale();
new MutationObserver(applyBritishDateLocale).observe(document.documentElement, {
    childList: true,
    subtree: true,
});

createInertiaApp({
    title: (title) => title.startsWith(exactTitlePrefix)
        ? title.slice(exactTitlePrefix.length)
        : `${title} - ${appName}`,
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.jsx`,
            import.meta.glob('./Pages/**/*.jsx'),
        ),
    setup({ el, App, props }) {
        const root = createRoot(el);

        root.render(<App {...props} />);
    },
    progress: {
        color: '#4B5563',
    },
});
