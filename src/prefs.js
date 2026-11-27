import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class SmartPanelPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;

        const page = new Adw.PreferencesPage({title: 'Smart Panel', icon_name: 'preferences-desktop-apps-symbolic'});
        window.add(page);

        const layout = new Adw.PreferencesGroup({title: 'Layout'});
        page.add(layout);
        layout.add(this._comboRow(settings, 'position', 'Position', [['bottom', 'Bottom'], ['top', 'Top']]));
        layout.add(this._spinRow(settings, 'panel-height', 'Panel height', 32, 96, 1, 0));
        layout.add(this._spinRow(settings, 'icon-size', 'Application icon size', 16, 72, 1, 0));
        layout.add(this._spinRow(settings, 'launcher-icon-size', 'Launcher icon size', 16, 72, 1, 0));
        layout.add(this._comboRow(settings, 'launcher-icon', 'Launcher icon', [
            ['skull', 'Skull'],
            ['bow', 'Bow'],
            ['spiderman', 'Spider-Man'],
            ['grid', 'Application grid'],
        ], 'Picture on the button that opens the application grid.'));
        layout.add(this._switchRow(settings, 'show-clock', 'Show clock',
            'Time on the right side of this panel. The top bar is left as it is.'));
        layout.add(this._switchRow(settings, 'show-desktop-button', 'Show Desktop button',
            'Minimizes every window. Click again to restore them.'));

        const badges = new Adw.PreferencesGroup({title: 'Count badges'});
        page.add(badges);
        badges.add(this._switchRow(settings, 'show-badges', 'Show badges',
            'Adds the application’s unread count and its new notifications. Open windows are not counted.'));
        badges.add(this._comboRow(settings, 'badge-color', 'Badge color', [
            ['red', 'Red'],
            ['blue', 'Blue'],
            ['green', 'Green'],
        ]));

        const anim = new Adw.PreferencesGroup({title: 'Animations'});
        page.add(anim);
        anim.add(this._switchRow(settings, 'enable-animations', 'Enable animations'));
        anim.add(this._switchRow(settings, 'enable-hover-animations', 'Hover animations'));
        anim.add(this._spinRow(settings, 'animation-speed', 'Duration multiplier', 0.25, 3.0, 0.05, 2));
        anim.add(this._spinRow(settings, 'hover-zoom', 'Hover zoom', 1.0, 1.6, 0.05, 2));
    }

    _switchRow(settings, key, title, subtitle = null) {
        const row = new Adw.SwitchRow(subtitle ? {title, subtitle} : {title});
        settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    _spinRow(settings, key, title, min, max, step, digits) {
        const row = new Adw.SpinRow({
            title,
            digits,
            adjustment: new Gtk.Adjustment({lower: min, upper: max, step_increment: step}),
        });
        settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    _comboRow(settings, key, title, options, subtitle = null) {
        const props = {
            title,
            model: Gtk.StringList.new(options.map(([, label]) => label)),
        };
        if (subtitle)
            props.subtitle = subtitle;
        const row = new Adw.ComboRow(props);
        const sync = () => {
            const idx = options.findIndex(([value]) => value === settings.get_string(key));
            row.selected = Math.max(0, idx);
        };
        sync();
        settings.connect(`changed::${key}`, sync);
        row.connect('notify::selected', () => {
            const value = options[row.selected][0];
            if (settings.get_string(key) !== value)
                settings.set_string(key, value);
        });
        return row;
    }
}
