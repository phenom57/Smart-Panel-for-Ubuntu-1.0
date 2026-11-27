import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {BadgeManager} from './badges.js';
import {SmartPanel} from './panel.js';

const UBUNTU_DOCK = 'ubuntu-dock@ubuntu.com';
const EXTENSION_STATE_ACTIVE = 1;

export default class SmartPanelExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._badges = new BadgeManager();

        this._hideOverviewDash();
        this._createPanel();

        this._settings.connectObject(
            'changed::position', () => this._createPanel(),
            'changed::panel-height', () => this._createPanel(),
            this);

        if (Main.extensionManager.lookup(UBUNTU_DOCK)?.state === EXTENSION_STATE_ACTIVE) {
            Main.notify('Smart Panel',
                'Ubuntu Dock is also enabled. Run "gnome-extensions disable ubuntu-dock@ubuntu.com" for the best result.');
        }
    }

    disable() {
        this._settings.disconnectObject(this);
        this._panel?.destroy();
        this._panel = null;
        this._badges?.destroy();
        this._badges = null;
        this._restoreOverviewDash();
        this._settings = null;
    }

    _createPanel() {
        this._panel?.destroy();
        this._panel = new SmartPanel(this._settings, this._badges);

        if (Main.layoutManager._startingUp) {
            Main.layoutManager.connectObject('startup-complete', () => {
                Main.layoutManager.disconnectObject(this);
                this._panel?.slideIn();
            }, this);
        } else {
            this._panel.slideIn();
        }
    }

    // The overview's own dash is replaced by the panel; keep it collapsed.
    _hideOverviewDash() {
        const dash = Main.overview.dash;
        if (!dash)
            return;
        dash.hide();
        dash.set_height(1);
        dash.connectObject(
            'notify::visible', () => dash.visible && dash.hide(),
            'notify::height', () => dash.height !== 1 && dash.set_height(1),
            this);
    }

    _restoreOverviewDash() {
        const dash = Main.overview.dash;
        if (!dash)
            return;
        dash.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        dash.set_height(-1);
        dash.show();
    }
}
