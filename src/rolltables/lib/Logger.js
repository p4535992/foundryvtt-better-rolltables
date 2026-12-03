import { CONSTANTS } from "../constants/constants.js";

// ================================
// Logger utility
// ================================
/** Write module diagnostics and optional Foundry notifications. */
export default class Logger {
    /** Check whether module or developer-mode debug logging is enabled. */
    static get DEBUG() {
        return (
            game.settings.get(CONSTANTS.MODULE_ID, "debug") ||
            game.modules.get("_dev-mode")?.api?.getPackageDebugValue(CONSTANTS.MODULE_ID, "boolean")
        );
    }
    // export let debugEnabled = 0;
    // 0 = none, warnings = 1, debug = 2, all = 3

    /** Write diagnostic data when module debugging is enabled. */
    static debug(msg, ...args) {
        try {
            if (
                game.settings.get(CONSTANTS.MODULE_ID, "debug") ||
                game.modules.get("_dev-mode")?.api?.getPackageDebugValue(CONSTANTS.MODULE_ID, "boolean")
            ) {
                console.log(`DEBUG | ${CONSTANTS.MODULE_ID} | ${msg}`, ...args);
            }
        } catch (e) {
            console.error(e.message);
        }
        return msg;
    }

    /** Log an object together with its module context. */
    static logObject(...args) {
        return this.log("", args);
    }

    /** Write a module-prefixed message to the console. */
    static log(message, ...args) {
        try {
            message = `${CONSTANTS.MODULE_ID} | ${message}`;
            console.log(message.replace("<br>", "\n"), ...args);
        } catch (e) {
            console.error(e.message);
        }
        return message;
    }

    /** Show the message in Foundry and write it to the console. */
    static notify(message, ...args) {
        try {
            message = `${CONSTANTS.MODULE_ID} | ${message}`;
            ui.notifications?.notify(message);
            console.log(message.replace("<br>", "\n"), ...args);
        } catch (e) {
            console.error(e.message);
        }
        return message;
    }

    /** Log an informational message and optionally notify the user. */
    static info(info, notify = false, ...args) {
        try {
            info = `${CONSTANTS.MODULE_ID} | ${info}`;
            if (notify) {
                ui.notifications?.info(info);
            }
            console.log(info.replace("<br>", "\n"), ...args);
        } catch (e) {
            console.error(e.message);
        }
        return info;
    }

    /** Log a warning and optionally display it in Foundry. */
    static warn(warning, notify = false, ...args) {
        try {
            warning = `${CONSTANTS.MODULE_ID} | ${warning}`;
            if (notify) {
                ui.notifications?.warn(warning);
            }
            console.warn(warning.replace("<br>", "\n"), ...args);
        } catch (e) {
            console.error(e.message);
        }
        return warning;
    }

    /** Report an error together with the object being inspected. */
    static errorObject(...args) {
        return this.error("", false, args);
    }

    /** Report a module error and return an Error for callers to throw. */
    static error(error, notify = true, ...args) {
        try {
            error = `${CONSTANTS.MODULE_ID} | ${error}`;
            if (notify) {
                ui.notifications?.error(error);
            }
            console.error(error.replace("<br>", "\n"), ...args);
        } catch (e) {
            console.error(e.message);
        }
        return new Error(error.replace("<br>", "\n"));
    }

    /** Show an error that remains visible until dismissed. */
    static errorPermanent(error, notify = true, ...args) {
        try {
            error = `${CONSTANTS.MODULE_ID} | ${error}`;
            if (notify) {
                ui.notifications?.error(error, {
                    permanent: true,
                });
            }
            console.error(error.replace("<br>", "\n"), ...args);
        } catch (e) {
            console.error(e.message);
        }
        return new Error(error.replace("<br>", "\n"));
    }

    /** Write a time-stamped diagnostic message. */
    static timelog(message) {
        this.warn(Date.now(), message);
    }

    /** Localize the key and trim surrounding whitespace. */
    static i18n = (key) => {
        return game.i18n.localize(key)?.trim();
    };

    /** Interpolate the supplied data into a localized message. */
    static i18nFormat = (key, data = {}) => {
        return game.i18n.format(key, data)?.trim();
    };

    // setDebugLevel = (debugText): void => {
    //   debugEnabled = { none: 0, warn: 1, debug: 2, all: 3 }[debugText] || 0;
    //   // 0 = none, warnings = 1, debug = 2, all = 3
    //   if (debugEnabled >= 3) CONFIG.debug.hooks = true;
    // };

    /** Build the warning content shown by a module dialog. */
    static dialogWarning(message, icon = "fas fa-exclamation-triangle") {
        return `<p class="${CONSTANTS.MODULE_ID}-dialog">
        <i style="font-size:3rem;" class="${icon}"></i><br><br>
        <strong style="font-size:1.2rem;">${CONSTANTS.MODULE_ID}</strong>
        <br><br>${message}
    </p>`;
    }
}
