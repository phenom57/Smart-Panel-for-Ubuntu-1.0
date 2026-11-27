import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';

import {AppButton} from './appButton.js';

const Mode = Clutter.AnimationMode;

export const SmartPanel = GObject.registerClass(
class SmartPanel extends St.BoxLayout {
    _init(settings, badges) {
        super._init({name: 'smartPanel', style_class: 'smart-panel', reactive: true});
        this.settings = settings;
        this.badges = badges;
        this.isTop = settings.get_string('position') === 'top';
        if (this.isTop)
            this.add_style_class_name('top');

        this._buttons = new Map();
        this._appSystem = Shell.AppSystem.get_default();
        this._tracker = Shell.WindowTracker.get_default();
        this._favorites = AppFavorites.getAppFavorites();

        this._buildShowAppsButton();
        this.add_child(new St.Widget({style_class: 'smart-panel-separator', y_expand: true}));

        this._appsBox = new St.BoxLayout({style_class: 'smart-panel-apps', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this.add_child(this._appsBox);

        this._clock = new St.Label({style_class: 'smart-panel-clock', y_align: Clutter.ActorAlign.CENTER});
        this.add_child(this._clock);
        this._clockId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
            this._updateClock();
            return GLib.SOURCE_CONTINUE;
        });
        this._updateClock();

        this._hiddenWindows = [];
        this._watchedWindows = new WeakSet();
        this._desktopShown = false;
        this._desktopTooltip = null;
        this._desktopTooltipId = 0;
        this._buildShowDesktop();

        Main.layoutManager.addChrome(this, {affectsStruts: true, trackFullscreen: true});

        this._favorites.connectObject('changed', () => this._refresh(), this);
        this._appSystem.connectObject('app-state-changed', () => this._refresh(), this);
        this._tracker.connectObject('notify::focus-app', () => this._updateFocus(), this);
        this.badges.connectObject('changed', (_b, appId) => this._updateBadges(appId), this);
        global.display.connectObject(
            'window-demands-attention', (_d, w) => this._onUrgent(w),
            'window-marked-urgent', (_d, w) => this._onUrgent(w),
            this);
        Main.layoutManager.connectObject('monitors-changed', () => this._relayout(), this);
        Main.layoutManager.panelBox.connectObject('notify::height', () => this._relayout(), this);
        this.settings.connectObject(
            'changed::icon-size', () => this._updateIconSizes(),
            'changed::launcher-icon-size', () => this._updateLauncherIcon(),
            'changed::launcher-icon', () => this._updateLauncherIcon(),
            'changed::use-ghost-icon', () => this._updateLauncherIcon(),
            'changed::show-badges', () => this._updateBadges(null),
            'changed::badge-color', () => this._updateBadges(null),
            'changed::show-clock', () => this._updateClock(),
            'changed::show-desktop-button', () => this._updateShowDesktopVisibility(),
            'changed::enable-hover-animations', () => this._resetHover(),
            this);

        this.connect('destroy', () => {
            if (this._clockId)
                GLib.source_remove(this._clockId);
            this._clockId = 0;
            if (this._desktopTooltipId)
                GLib.source_remove(this._desktopTooltipId);
            this._desktopTooltipId = 0;
            this._desktopTooltip?.destroy();
            this._desktopTooltip = null;
            this._hiddenWindows = [];
        });

        this._relayout();
        this._refresh(false);
        this._updateFocus();
    }

    duration(ms) {
        if (!this.settings.get_boolean('enable-animations'))
            return 0;
        return Math.round(ms * this.settings.get_double('animation-speed'));
    }

    _buildShowAppsButton() {
        this._showAppsIcon = new St.Icon({
            icon_size: this.settings.get_int('launcher-icon-size'),
        });
        this._showAppsIcon.set_pivot_point(0.5, 0.5);
        this._updateLauncherIcon();

        this._showAppsButton = new St.Button({
            style_class: 'smart-panel-button smart-panel-showapps',
            reactive: true,
            can_focus: true,
            track_hover: true,
            accessible_name: _('Show Applications'),
            y_align: Clutter.ActorAlign.CENTER,
            child: this._showAppsIcon,
        });
        this._showAppsButton.connect('clicked', () => this._toggleAppGrid());
        this._showAppsButton.connect('notify::hover', () => {
            const hover = this._showAppsButton.hover && this.hoverEnabled();
            const scale = hover ? this.settings.get_double('hover-zoom') : 1;
            this._showAppsIcon.ease({
                scale_x: scale,
                scale_y: scale,
                translation_y: hover ? (this.isTop ? 2 : -2) : 0,
                duration: this.duration(200),
                mode: Mode.EASE_OUT_BACK,
            });
        });
        this.add_child(this._showAppsButton);
    }

    _iconFile(name) {
        return Gio.File.new_for_uri(import.meta.url)
            .get_parent()
            .get_child('icons')
            .get_child(name);
    }

    _launcherChoice() {
        if (this.settings.get_user_value('launcher-icon') === null &&
            !this.settings.get_boolean('use-ghost-icon'))
            return 'grid';
        return this.settings.get_string('launcher-icon');
    }

    _updateLauncherIcon() {
        const size = this.settings.get_int('launcher-icon-size');
        const choice = this._launcherChoice();
        const files = {skull: 'ghost-skull.svg', bow: 'bow.svg', spiderman: 'spider-mask.svg'};
        if (files[choice]) {
            this._showAppsIcon.gicon = new Gio.FileIcon({file: this._iconFile(files[choice])});
        } else {
            this._showAppsIcon.gicon = null;
            this._showAppsIcon.icon_name = 'view-app-grid-symbolic';
        }
        this._showAppsIcon.icon_size = size;
    }

    hoverEnabled() {
        return this.settings.get_boolean('enable-hover-animations');
    }

    _buildShowDesktop() {
        this._showDesktopSeparator = new St.Widget({
            style_class: 'smart-panel-show-desktop-separator',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this._showDesktopSeparator);

        this._showDesktopMark = new St.Widget({
            style_class: 'smart-panel-show-desktop-mark',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._showDesktopMark.set_pivot_point(0.5, 0.5);

        this._showDesktopButton = new St.Button({
            style_class: 'smart-panel-show-desktop',
            reactive: true,
            can_focus: true,
            track_hover: true,
            accessible_name: _('Show Desktop'),
            y_align: Clutter.ActorAlign.FILL,
            y_expand: true,
            child: this._showDesktopMark,
        });
        this._showDesktopButton.connect('clicked', () => this._toggleShowDesktop());
        this._showDesktopButton.connect('notify::hover', () => this._onShowDesktopHover());
        this.add_child(this._showDesktopButton);
        this._updateShowDesktopVisibility();
    }

    _updateShowDesktopVisibility() {
        const visible = this.settings.get_boolean('show-desktop-button');
        this._showDesktopSeparator.visible = visible;
        this._showDesktopButton.visible = visible;
        if (!visible)
            this._hideDesktopTooltip();
    }

    _onShowDesktopHover() {
        const hover = this._showDesktopButton.hover;
        if (this.hoverEnabled()) {
            this._showDesktopMark.ease({
                scale_y: hover ? 1.25 : 1,
                duration: this.duration(160),
                mode: Mode.EASE_OUT_QUAD,
            });
        }
        if (hover) {
            this._desktopTooltipId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => {
                this._desktopTooltipId = 0;
                this._showDesktopTooltip();
                return GLib.SOURCE_REMOVE;
            });
        } else {
            this._hideDesktopTooltip();
        }
    }

    _showDesktopTooltip() {
        if (this._desktopTooltip || !this._showDesktopButton.hover)
            return;
        const tooltip = new St.Label({
            style_class: 'smart-panel-tooltip',
            text: _('Show Desktop'),
            opacity: 0,
        });
        Main.uiGroup.add_child(tooltip);
        this._desktopTooltip = tooltip;

        const [x, y] = this._showDesktopButton.get_transformed_position();
        const [w, h] = this._showDesktopButton.get_transformed_size();
        const [tw, th] = tooltip.get_size();
        const monitor = Main.layoutManager.primaryMonitor;
        const gap = 10;
        const tx = Math.max(monitor.x, Math.min(Math.round(x + (w - tw) / 2), monitor.x + monitor.width - tw));
        const ty = this.isTop ? Math.round(y + h + gap) : Math.round(y - th - gap);
        tooltip.set_position(tx, ty);
        tooltip.translation_y = this.isTop ? -6 : 6;
        tooltip.ease({opacity: 255, translation_y: 0, duration: this.duration(160), mode: Mode.EASE_OUT_QUAD});
    }

    _hideDesktopTooltip() {
        if (this._desktopTooltipId) {
            GLib.source_remove(this._desktopTooltipId);
            this._desktopTooltipId = 0;
        }
        const tooltip = this._desktopTooltip;
        if (!tooltip)
            return;
        this._desktopTooltip = null;
        tooltip.remove_all_transitions();
        tooltip.destroy();
    }

    _desktopWindows() {
        const seen = new Set();
        const windows = [];
        const workspaceManager = global.workspace_manager;
        for (let i = 0; i < workspaceManager.n_workspaces; i++) {
            const workspace = workspaceManager.get_workspace_by_index(i);
            const listed = global.display.get_tab_list(Meta.TabList.NORMAL_ALL, workspace);
            for (const window of listed) {
                if (seen.has(window) || window.skip_taskbar)
                    continue;
                if (window.get_window_type() !== Meta.WindowType.NORMAL)
                    continue;
                seen.add(window);
                windows.push(window);
            }
        }
        return windows;
    }

    _toggleShowDesktop() {
        this._hideDesktopTooltip();
        if (this._desktopShown)
            this._restoreDesktop();
        else
            this._showTheDesktop();

        if (this.hoverEnabled()) {
            this._showDesktopMark.ease({
                scale_x: 0.6,
                duration: this.duration(80),
                mode: Mode.EASE_OUT_QUAD,
                onStopped: () => {
                    this._showDesktopMark.ease({
                        scale_x: 1,
                        duration: this.duration(140),
                        mode: Mode.EASE_OUT_BACK,
                    });
                },
            });
        }
    }

    _showTheDesktop() {
        const hidden = [];
        for (const window of this._desktopWindows()) {
            if (window.minimized)
                continue;
            if (typeof window.can_minimize === 'function' && !window.can_minimize())
                continue;
            try {
                window.minimize();
            } catch (e) {
                continue;
            }
            hidden.push(window);
            if (!this._watchedWindows.has(window)) {
                this._watchedWindows.add(window);
                window.connectObject('unmanaged', () => {
                    this._hiddenWindows = this._hiddenWindows.filter(item => item !== window);
                    if (this._hiddenWindows.length === 0)
                        this._desktopShown = false;
                    this._syncShowDesktopStyle();
                }, this);
            }
        }
        this._hiddenWindows = hidden;
        this._desktopShown = hidden.length > 0;
        this._syncShowDesktopStyle();
    }

    _restoreDesktop() {
        const windows = this._hiddenWindows;
        this._hiddenWindows = [];
        this._desktopShown = false;
        for (let i = windows.length - 1; i >= 0; i--) {
            const window = windows[i];
            try {
                if (window.minimized)
                    window.unminimize();
            } catch (e) {
                // The window closed while the desktop was showing.
            }
        }
        this._syncShowDesktopStyle();
    }

    _syncShowDesktopStyle() {
        if (this._desktopShown)
            this._showDesktopButton.add_style_class_name('active');
        else
            this._showDesktopButton.remove_style_class_name('active');
    }

    _toggleAppGrid() {
        if (Main.overview.visible && Main.overview.dash?.showAppsButton?.checked)
            Main.overview.hide();
        else
            Main.overview.showApps();

        this._showAppsIcon.ease({
            scale_x: 0.88,
            scale_y: 0.88,
            duration: this.duration(90),
            mode: Mode.EASE_OUT_QUAD,
            onStopped: () => {
                if (!this._showAppsIcon)
                    return;
                this._showAppsIcon.ease({
                    scale_x: 1,
                    scale_y: 1,
                    rotation_angle_z: this._showAppsIcon.rotation_angle_z + 90,
                    duration: this.duration(280),
                    mode: Mode.EASE_OUT_BACK,
                });
            },
        });
    }

    _relayout() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const height = this.settings.get_int('panel-height') * scale;
        const y = this.isTop
            ? monitor.y + Main.layoutManager.panelBox.height
            : monitor.y + monitor.height - height;
        this.set_position(monitor.x, y);
        this.set_size(monitor.width, height);
    }

    slideIn() {
        this.translation_y = this.isTop ? -this.height : this.height;
        this.opacity = 0;
        this.ease({translation_y: 0, opacity: 255, duration: this.duration(500), mode: Mode.EASE_OUT_EXPO});
    }

    beginReorder(button) {
        this._reordering = true;
        this._reorderSnapshot = this._appsBox.get_children().slice();
        button.add_style_class_name('dragging');
    }

    moveReorder(button, stageX) {
        const children = this._appsBox.get_children();
        let index = 0;
        for (const child of children) {
            if (child === button)
                continue;
            const [x] = child.get_transformed_position();
            if (stageX > x + child.width / 2)
                index++;
        }
        if (children.indexOf(button) !== index)
            this._appsBox.set_child_at_index(button, index);
    }

    cancelReorder(button) {
        button.remove_style_class_name('dragging');
        const snapshot = this._reorderSnapshot ?? [];
        this._reorderSnapshot = null;
        this._reordering = false;
        snapshot.forEach((child, index) => {
            if (child.get_parent() === this._appsBox)
                this._appsBox.set_child_at_index(child, index);
        });
    }

    endReorder(button) {
        button.remove_style_class_name('dragging');
        this._commitReorder(button);
        this._reorderSnapshot = null;
        this._reordering = false;
        this._refresh(false);
    }

    _commitReorder(button) {
        const children = this._appsBox.get_children();
        const others = children.filter(child => child !== button);
        const favoriteCount = others.filter(child => this._favorites.isFavorite(child.app.id)).length;
        const index = children.indexOf(button);
        if (index < 0)
            return;
        const id = button.app.id;

        if (this._favorites.isFavorite(id)) {
            if (index > favoriteCount)
                this._favorites.removeFavorite(id);
            else
                this._favorites.moveFavoriteToPos(id, index);
        } else if (index < favoriteCount) {
            this._favorites.addFavoriteAtPos(id, index);
        }

        const byId = new Map(children.map(child => [child.app.id, child]));
        const ordered = [];
        for (const app of this._favorites.getFavorites()) {
            const child = byId.get(app.id);
            if (child)
                ordered.push(child);
        }
        for (const child of children) {
            if (!this._favorites.isFavorite(child.app.id))
                ordered.push(child);
        }

        const next = new Map();
        ordered.forEach((child, childIndex) => {
            this._appsBox.set_child_at_index(child, childIndex);
            next.set(child.app.id, child);
        });
        this._buttons = next;
    }

    _refresh(animate = true) {
        if (this._reordering)
            return;

        const apps = new Map();
        for (const app of this._favorites.getFavorites())
            apps.set(app.id, app);

        const order = [...this._buttons.keys()];
        const rank = id => (order.includes(id) ? order.indexOf(id) : Infinity);
        this._appSystem.get_running()
            .filter(app => !apps.has(app.id))
            .sort((a, b) => rank(a.id) - rank(b.id))
            .forEach(app => apps.set(app.id, app));

        for (const [id, button] of this._buttons) {
            if (!apps.has(id)) {
                this._buttons.delete(id);
                if (animate)
                    button.animateOut();
                else
                    button.destroy();
            }
        }

        let index = 0;
        for (const [id, app] of apps) {
            let button = this._buttons.get(id);
            if (!button) {
                button = new AppButton(app, this);
                this._buttons.set(id, button);
                this._appsBox.add_child(button);
                if (animate)
                    button.animateIn();
            }
            this._appsBox.set_child_at_index(button, index++);
            button.updateRunning();
        }
        this._updateFocus();
    }

    _updateFocus() {
        const focusApp = this._tracker.focus_app;
        for (const button of this._buttons.values())
            button.setFocused(button.app === focusApp);
    }

    _updateBadges(appId) {
        if (appId) {
            this._buttons.get(appId)?.updateBadge();
            return;
        }
        for (const button of this._buttons.values())
            button.updateBadge();
    }

    _updateIconSizes() {
        const size = this.settings.get_int('icon-size');
        for (const button of this._buttons.values())
            button.setIconSize(size);
    }

    _resetHover() {
        this._showAppsIcon?.ease({
            scale_x: 1,
            scale_y: 1,
            translation_y: 0,
            duration: this.duration(120),
            mode: Mode.EASE_OUT_QUAD,
        });
        for (const button of this._buttons.values())
            button.resetHover();
    }

    _onUrgent(window) {
        const app = this._tracker.get_window_app(window);
        if (app)
            this._buttons.get(app.id)?.wiggle();
    }

    _updateClock() {
        const show = this.settings.get_boolean('show-clock');
        this._clock.visible = show;
        if (show)
            this._clock.text = GLib.DateTime.new_now_local().format('%a %H:%M');
    }
});
