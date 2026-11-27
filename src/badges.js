import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

const UNITY_IFACE = 'com.canonical.Unity.LauncherEntry';

/**
 * Collects per-app counts from two sources and emits 'changed' (appId|null):
 *  - Unity LauncherEntry D-Bus API (Telegram, Thunderbird, Chrome, Slack… send "count")
 *  - GNOME Shell message tray notifications
 */
export class BadgeManager extends Signals.EventEmitter {
    constructor() {
        super();
        this._unity = new Map();
        this._notifications = new Map();
        this._tracked = [];
        this._recountId = 0;

        this._unitySignalId = Gio.DBus.session.signal_subscribe(
            null, UNITY_IFACE, 'Update', null, null, Gio.DBusSignalFlags.NONE,
            (_conn, _sender, _path, _iface, _signal, params) => this._onUnityUpdate(params));

        // Apps only emit LauncherEntry updates when someone owns com.canonical.Unity.
        this._unityNameId = Gio.DBus.session.own_name('com.canonical.Unity',
            Gio.BusNameOwnerFlags.ALLOW_REPLACEMENT, null, null);

        Main.messageTray.connectObject(
            'source-added', () => this._queueRecount(),
            'source-removed', () => this._queueRecount(),
            this);
        this._recountNotifications();
    }

    destroy() {
        Gio.DBus.session.signal_unsubscribe(this._unitySignalId);
        Gio.DBus.session.unown_name(this._unityNameId);
        Main.messageTray.disconnectObject(this);
        this._untrackAll();
        if (this._recountId) {
            GLib.source_remove(this._recountId);
            this._recountId = 0;
        }
        this._unity.clear();
        this._notifications.clear();
    }

    _onUnityUpdate(params) {
        let uri, props;
        try {
            [uri, props] = params.recursiveUnpack();
        } catch (e) {
            return;
        }
        const appId = uri.replace(/^application:\/\//, '');
        const entry = {...(this._unity.get(appId) ?? {}), ...props};
        this._unity.set(appId, entry);
        this.emit('changed', appId);
    }

    _queueRecount() {
        if (this._recountId)
            return;
        this._recountId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._recountId = 0;
            this._recountNotifications();
            return GLib.SOURCE_REMOVE;
        });
    }

    _track(obj, ...args) {
        obj.connectObject(...args, this);
        this._tracked.push(obj);
    }

    _untrackAll() {
        for (const obj of this._tracked)
            obj.disconnectObject(this);
        this._tracked = [];
    }

    _recountNotifications() {
        this._untrackAll();
        this._notifications.clear();
        const recount = () => this._queueRecount();

        for (const source of Main.messageTray.getSources()) {
            this._track(source, 'notification-added', recount);
            const app = source.app ?? source._app;
            if (!app?.id)
                continue;

            for (const notification of source.notifications) {
                this._track(notification, 'notify::acknowledged', recount);
                this._track(notification, 'destroy', recount);
                // acknowledged means the banner was shown. That is the
                // closest signal Shell exposes; it is not an in-app unread count.
                if (notification.acknowledged)
                    continue;
                this._notifications.set(app.id, (this._notifications.get(app.id) ?? 0) + 1);
            }
        }
        this.emit('changed', null);
    }

    isUrgent(app) {
        return !!this._unity.get(app.id)?.urgent;
    }

    /**
     * App-reported count when the application sends one, otherwise
     * notifications GNOME has not shown yet. Open windows are not counted.
     * @param {Shell.App} app
     * @returns {number}
     */
    getBadge(app) {
        const unity = this._unity.get(app.id);
        const unityCount = unity?.['count-visible'] ? Number(unity.count ?? 0) : 0;
        if (unityCount > 0)
            return unityCount;
        return this._notifications.get(app.id) ?? 0;
    }
}
