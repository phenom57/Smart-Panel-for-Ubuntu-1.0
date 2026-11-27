import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';

const {CENTER, START, END} = Clutter.ActorAlign;
const Mode = Clutter.AnimationMode;
const MAX_DOTS = 4;

export const AppButton = GObject.registerClass(
class AppButton extends St.Button {
    _init(app, panel) {
        super._init({
            style_class: 'smart-panel-button',
            reactive: true,
            can_focus: true,
            track_hover: true,
            button_mask: St.ButtonMask.ONE | St.ButtonMask.TWO | St.ButtonMask.THREE,
            y_align: CENTER,
        });
        this.app = app;
        this._panel = panel;
        this._dotActors = [];
        this._badgeCount = 0;
        this._tooltip = null;
        this._tooltipId = 0;
        this._menu = null;
        this._switcher = null;

        this._column = new St.BoxLayout({vertical: true, x_align: CENTER});
        this._column.set_pivot_point(0.5, 0.5);
        this._iconStack = new St.Widget({layout_manager: new Clutter.BinLayout(), x_align: CENTER});
        this._iconStack.set_pivot_point(0.5, panel.isTop ? 0 : 1);
        this._iconBin = new St.Bin({x_align: CENTER, y_align: CENTER});
        this._dots = new St.BoxLayout({style_class: 'smart-panel-dots', x_align: CENTER});

        this._badge = new St.Label({
            style_class: 'smart-panel-badge',
            x_align: END, y_align: START,
            x_expand: true, y_expand: true,
            visible: false,
        });
        this._badge.set_pivot_point(0.5, 0.5);
        this._iconStack.add_child(this._iconBin);
        this._iconStack.add_child(this._badge);
        this._column.add_child(this._iconStack);
        this._column.add_child(this._dots);
        this.set_child(this._column);

        this.setIconSize(panel.settings.get_int('icon-size'));

        this._reorderActive = false;
        this._suppressClick = false;
        this._grab = null;
        this._grabEventId = 0;

        this.connect('notify::hover', () => this._onHover());
        this.connect('button-press-event', (_actor, event) => this._onButtonPress(event));
        this.connect('clicked', (_b, button) => this._onClicked(button));
        this.connect('destroy', () => this._onDestroy());
        this.app.connectObject('windows-changed', () => this.updateRunning(), this);

        this.updateRunning();
    }

    _d(ms) {
        return this._panel.duration(ms);
    }

    setIconSize(size) {
        this._iconBin.set_child(this.app.create_icon_texture(size));
    }

    _windows() {
        return this.app.get_windows().filter(w => !w.skip_taskbar);
    }

    // ---------- interaction ----------

    _onButtonPress(event) {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY || this._grab)
            return Clutter.EVENT_PROPAGATE;

        const [x] = event.get_coords();
        this._pressX = x;
        this._reorderActive = false;
        try {
            this._grab = global.stage.grab(this);
        } catch (e) {
            this._grab = null;
            return Clutter.EVENT_PROPAGATE;
        }
        this._grabEventId = this.connect('event', (_actor, grabbed) => this._onGrabbedEvent(grabbed));
        return Clutter.EVENT_PROPAGATE;
    }

    _onGrabbedEvent(event) {
        const type = event.type();
        if (type === Clutter.EventType.MOTION || type === Clutter.EventType.TOUCH_UPDATE) {
            const [x] = event.get_coords();
            if (!this._reorderActive) {
                const threshold = Clutter.Settings.get_default().dnd_drag_threshold || 8;
                if (Math.abs(x - this._pressX) < threshold)
                    return Clutter.EVENT_PROPAGATE;
                this._reorderActive = true;
                this._suppressClick = true;
                this.fake_release();
                this._hideTooltip();
                this._menu?.close();
                this._switcher?.close();
                this.add_style_class_name('dragging');
                this._panel.beginReorder(this);
            }
            this._panel.moveReorder(this, x);
            return Clutter.EVENT_STOP;
        }

        if (type === Clutter.EventType.KEY_PRESS &&
            this._reorderActive &&
            event.get_key_symbol() === Clutter.KEY_Escape) {
            this._finishReorder(false);
            return Clutter.EVENT_STOP;
        }

        if (type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END) {
            const dragged = this._reorderActive;
            this._finishReorder(dragged);
            return dragged ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
        }

        return Clutter.EVENT_PROPAGATE;
    }

    _finishReorder(commit) {
        const dragged = this._reorderActive;
        this._reorderActive = false;
        if (this._grabEventId) {
            this.disconnect(this._grabEventId);
            this._grabEventId = 0;
        }
        this._grab?.dismiss();
        this._grab = null;
        if (!dragged)
            return;
        this.remove_style_class_name('dragging');
        if (commit)
            this._panel.endReorder(this);
        else
            this._panel.cancelReorder(this);
    }

    _onClicked(button) {
        if (this._suppressClick) {
            this._suppressClick = false;
            return;
        }
        this._hideTooltip();
        if (button === Clutter.BUTTON_SECONDARY) {
            this._openMenu();
            return;
        }

        if (button === Clutter.BUTTON_MIDDLE) {
            this.bounce();
            this.app.open_new_window(-1);
            return;
        }

        if (this.app.state === Shell.AppState.STOPPED)
            this.bounce();

        const windows = this._windows();
        if (windows.length > 1 && !Main.overview.visible) {
            this._openWindowSwitcher();
            return;
        }

        const focused = Shell.WindowTracker.get_default().focus_app === this.app;
        if (focused && windows.length === 1 && !Main.overview.visible) {
            windows[0].minimize();
        } else {
            this.app.activate();
            Main.overview.hide();
        }
    }

    _openWindowSwitcher() {
        this._menu?.close();
        if (!this._switcher) {
            const side = this._panel.isTop ? St.Side.TOP : St.Side.BOTTOM;
            this._switcher = new PopupMenu.PopupMenu(this, 0.5, side);
            this._switcher.actor.add_style_class_name('smart-panel-window-switcher');
            Main.uiGroup.add_child(this._switcher.actor);
            this._switcher.actor.hide();
            this._switcherManager = new PopupMenu.PopupMenuManager(this);
            this._switcherManager.addMenu(this._switcher);
        }

        this._switcher.removeAll();
        const focusWindow = global.display.focus_window;
        for (const window of this._windows()) {
            const title = window.get_title() || this.app.get_name();
            const label = window.minimized ? `${title} (minimized)` : title;
            const item = this._switcher.addAction(label, () => {
                Main.activateWindow(window);
                Main.overview.hide();
            });
            if (window === focusWindow)
                item.setOrnament(PopupMenu.Ornament.DOT);
        }
        this._switcher.open(true);
    }

    _openMenu() {
        if (!this._menu) {
            const side = this._panel.isTop ? St.Side.TOP : St.Side.BOTTOM;
            this._menu = new PopupMenu.PopupMenu(this, 0.5, side);
            Main.uiGroup.add_child(this._menu.actor);
            this._menu.actor.hide();
            this._menuManager = new PopupMenu.PopupMenuManager(this);
            this._menuManager.addMenu(this._menu);
        }

        this._switcher?.close();
        this._menu.removeAll();
        this._menu.addAction('New Window', () => {
            this.bounce();
            this.app.open_new_window(-1);
        });

        const favorites = AppFavorites.getAppFavorites();
        if (favorites.isFavorite(this.app.id))
            this._menu.addAction('Unpin from Panel', () => favorites.removeFavorite(this.app.id));
        else
            this._menu.addAction('Pin to Panel', () => favorites.addFavorite(this.app.id));

        if (this.app.state !== Shell.AppState.STOPPED) {
            this._menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            this._menu.addAction('Quit', () => this.app.request_quit());
        }
        this._menu.open(true);
    }

    // ---------- animations ----------

    resetHover() {
        this._iconStack.ease({
            scale_x: 1,
            scale_y: 1,
            translation_y: 0,
            duration: this._d(120),
            mode: Mode.EASE_OUT_QUAD,
        });
    }

    _onHover() {
        if (this._reorderActive)
            return;
        const hover = this.hover && this._panel.hoverEnabled();
        const zoom = hover ? this._panel.settings.get_double('hover-zoom') : 1;
        const lift = hover ? (this._panel.isTop ? 3 : -3) : 0;
        this._iconStack.ease({
            scale_x: zoom,
            scale_y: zoom,
            translation_y: lift,
            duration: this._d(200),
            mode: Mode.EASE_OUT_BACK,
        });

        if (this.hover) {
            this._tooltipId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 450, () => {
                this._tooltipId = 0;
                this._showTooltip();
                return GLib.SOURCE_REMOVE;
            });
        } else {
            this._hideTooltip();
        }
    }

    bounce() {
        const height = this._panel.isTop ? 10 : -10;
        this._column.remove_transition('translation-y');
        this._column.translation_y = 0;
        this._column.ease({
            translation_y: height,
            duration: this._d(170),
            mode: Mode.EASE_OUT_QUAD,
            autoReverse: true,
            repeatCount: 3,
            onStopped: () => (this._column.translation_y = 0),
        });
    }

    wiggle() {
        this._column.remove_transition('rotation-angle-z');
        this._column.rotation_angle_z = -10;
        this._column.ease({
            rotation_angle_z: 10,
            duration: this._d(70),
            mode: Mode.EASE_IN_OUT_SINE,
            autoReverse: true,
            repeatCount: 7,
            onStopped: () => (this._column.rotation_angle_z = 0),
        });
    }

    animateIn() {
        this.set_pivot_point(0.5, 0.5);
        this.opacity = 0;
        this.scale_x = this.scale_y = 0.3;
        this.ease({
            opacity: 255,
            scale_x: 1,
            scale_y: 1,
            duration: this._d(320),
            mode: Mode.EASE_OUT_BACK,
        });
    }

    animateOut() {
        this.reactive = false;
        this._hideTooltip();
        this.set_pivot_point(0.5, 0.5);
        this.ease({
            opacity: 0,
            scale_x: 0,
            scale_y: 0,
            width: 0,
            duration: this._d(260),
            mode: Mode.EASE_IN_QUAD,
            onStopped: () => this.destroy(),
        });
    }

    // ---------- state ----------

    setFocused(focused) {
        if (focused)
            this.add_style_class_name('focused');
        else
            this.remove_style_class_name('focused');
    }

    updateRunning() {
        const shown = Math.min(this._windows().length, MAX_DOTS);

        while (this._dotActors.length < shown) {
            const dot = new St.Widget({style_class: 'smart-panel-dot', opacity: 0, scale_x: 0});
            dot.set_pivot_point(0.5, 0.5);
            this._dots.add_child(dot);
            this._dotActors.push(dot);
            dot.ease({opacity: 255, scale_x: 1, duration: this._d(260), mode: Mode.EASE_OUT_BACK});
        }
        while (this._dotActors.length > shown) {
            const dot = this._dotActors.pop();
            dot.ease({
                opacity: 0,
                scale_x: 0,
                duration: this._d(200),
                mode: Mode.EASE_IN_QUAD,
                onStopped: () => dot.destroy(),
            });
        }
        this.updateBadge();
    }

    updateBadge() {
        const settings = this._panel.settings;
        const count = settings.get_boolean('show-badges')
            ? this._panel.badges.getBadge(this.app)
            : 0;

        const badge = this._badge;
        badge.remove_style_class_name('blue');
        badge.remove_style_class_name('green');
        const color = settings.get_string('badge-color');
        if (color === 'blue' || color === 'green')
            badge.add_style_class_name(color);
        if (count > 0) {
            badge.text = count > 99 ? '99+' : `${count}`;

            if (!badge.visible || this._badgeCount === 0) {
                // Pop in
                badge.remove_all_transitions();
                badge.show();
                badge.opacity = 0;
                badge.scale_x = badge.scale_y = 0;
                badge.ease({
                    opacity: 255, scale_x: 1, scale_y: 1,
                    duration: this._d(350), mode: Mode.EASE_OUT_BACK,
                });
            } else if (count !== this._badgeCount) {
                // Pulse on change
                badge.remove_all_transitions();
                badge.opacity = 255;
                badge.scale_x = badge.scale_y = 1.45;
                badge.ease({
                    scale_x: 1, scale_y: 1,
                    duration: this._d(600), mode: Mode.EASE_OUT_ELASTIC,
                });
            }
        } else if (badge.visible && this._badgeCount > 0) {
            badge.remove_all_transitions();
            badge.ease({
                opacity: 0, scale_x: 0, scale_y: 0,
                duration: this._d(200), mode: Mode.EASE_IN_BACK,
                onStopped: () => {
                    if (this._badgeCount === 0)
                        badge.hide();
                },
            });
        }
        this._badgeCount = count;

        const urgent = this._panel.badges.isUrgent(this.app);
        if (urgent && !this._urgent)
            this.wiggle();
        this._urgent = urgent;
    }

    // ---------- tooltip ----------

    _showTooltip() {
        if (this._tooltip || this._menu?.isOpen || !this.hover)
            return;

        const tooltip = new St.Label({style_class: 'smart-panel-tooltip', text: this.app.get_name(), opacity: 0});
        Main.uiGroup.add_child(tooltip);
        this._tooltip = tooltip;

        const [x, y] = this.get_transformed_position();
        const [w, h] = this.get_transformed_size();
        const [tw, th] = tooltip.get_size();
        const monitor = Main.layoutManager.primaryMonitor;
        const gap = 10;
        const tx = Math.max(monitor.x, Math.min(Math.round(x + (w - tw) / 2), monitor.x + monitor.width - tw));
        const ty = this._panel.isTop ? Math.round(y + h + gap) : Math.round(y - th - gap);
        tooltip.set_position(tx, ty);
        tooltip.translation_y = this._panel.isTop ? -8 : 8;
        tooltip.ease({opacity: 255, translation_y: 0, duration: this._d(180), mode: Mode.EASE_OUT_QUAD});
    }

    _hideTooltip() {
        if (this._tooltipId) {
            GLib.source_remove(this._tooltipId);
            this._tooltipId = 0;
        }
        const tooltip = this._tooltip;
        if (!tooltip)
            return;
        this._tooltip = null;
        tooltip.ease({
            opacity: 0,
            duration: this._d(120),
            mode: Mode.EASE_OUT_QUAD,
            onStopped: () => tooltip.destroy(),
        });
    }

    _onDestroy() {
        if (this._tooltipId)
            GLib.source_remove(this._tooltipId);
        this._tooltipId = 0;
        this._finishReorder(false);
        this._tooltip?.destroy();
        this._tooltip = null;
        this._menu?.destroy();
        this._menu = null;
        this._switcher?.destroy();
        this._switcher = null;
    }
});
