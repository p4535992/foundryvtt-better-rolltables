/** @import { Actor, ChatMessage, Folder, Item, RollTable } from "../types.js" */

import Logger from "./Logger.js";

/** Resolve document references supplied by macros and sheet actions. */
export class RetrieveHelpers {
    /**
     * Look up a document UUID using its world collection or compendium.
     *
     * @param {object} options Lookup fields.
     * @param {string} [options.documentName]
     * @param {string} [options.documentId]
     * @param {("User"|"Folder"|"Actor"|"Item"|"Scene"|"Combat"|"JournalEntry"|"Macro"|"Playlist"|"RollTable"|"Cards"|"ChatMessage"|"Setting"|"FogExploration")} [options.documentCollectionType]
     * @param {string} [options.documentPack]
     * @param {boolean} [options.ignoreError=false]
     */
    static retrieveUuid({ documentName, documentId, documentCollectionType, documentPack, ignoreError = false }) {
        let uuid = null;
        if (documentCollectionType && (!documentPack || documentPack === "world")) {
            const collection = game.collections.get(documentCollectionType);
            if (!collection) {
                // DO NOTHING
                Logger.warn(`Cannot retrieve collection for ${collection}`);
            } else {
                // Get the original document, if the name still matches - take no action
                const original = documentId ? collection.get(documentId) : null;
                if (original) {
                    if (documentName) {
                        if (original.name !== documentName) {
                            // DO NOTHING
                        } else {
                            return original.uuid;
                        }
                    } else {
                        return original.uuid;
                    }
                }
                // Otherwise, find the document by ID or name (ID preferred)
                const doc = collection.find((e) => e.id === documentId || e.name === documentName) || null;
                if (doc) {
                    return doc.uuid;
                }
            }
        }
        if (documentPack) {
            const pack = RetrieveHelpers.getCompendiumCollectionSync(documentPack, ignoreError);
            if (!pack) {
                // DO NOTHING
                Logger.warn(`Cannot retrieve pack for ${documentPack}`);
            } else {
                // Get the original entry, if the name still matches - take no action
                const original = documentId ? pack.index.get(documentId) : null;
                if (original) {
                    if (documentName) {
                        if (original.name !== documentName) {
                            // DO NOTHING
                        } else {
                            return original.uuid;
                        }
                    } else {
                        return original.uuid;
                    }
                }

                // Otherwise, find the document by ID or name (ID preferred)
                const doc = pack.index.find((i) => i._id === documentId || i.name === documentName) || null;
                if (doc) {
                    return doc.uuid;
                }
            }
        }
        return uuid;
    }

    /** Resolve a UUID or unwrap a placeable object's document. */
    static getDocument(target) {
        if (RetrieveHelpers.stringIsUuid(target)) {
            target = fromUuidSync(target);
        }
        return target?.document ?? target;
    }

    /** Check whether a string resolves to a Foundry document UUID. */
    static stringIsUuid(inId) {
        const valid = typeof inId === "string" && (inId.match(/\./g) || []).length && !inId.endsWith(".");
        if (valid) {
            return !!fromUuidSync(inId);
        } else {
            return false;
        }
    }

    /** Return a document's UUID from a document, placeable or UUID reference. */
    static getUuid(target) {
        if (RetrieveHelpers.stringIsUuid(target)) {
            return target;
        }
        const document = RetrieveHelpers.getDocument(target);
        return document?.uuid ?? false;
    }

    /** Resolve the compendium collection from the supplied reference using the available world or pack data. */
    static getCompendiumCollectionSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`CompendiumCollection is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof CompendiumCollection) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof CompendiumCollection) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.packs.get(targetTmp)) {
                targetTmp = game.packs.get(targetTmp);
            } else if (!ignoreName && game.packs.getName(targetTmp)) {
                targetTmp = game.packs.getName(targetTmp);
            }
        }
        // }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`CompendiumCollection is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`CompendiumCollection is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof CompendiumCollection)) {
            if (ignoreError) {
                Logger.warn(`Invalid CompendiumCollection`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid CompendiumCollection`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the compendium collection from the supplied reference, loading the document when necessary. */
    static async getCompendiumCollectionAsync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`CompendiumCollection is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof CompendiumCollection) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof CompendiumCollection) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            if (game.packs.get(targetTmp)) {
                targetTmp = game.packs.get(targetTmp);
            } else if (!ignoreName && game.packs.getName(targetTmp)) {
                targetTmp = game.packs.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`CompendiumCollection is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`CompendiumCollection is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof CompendiumCollection)) {
            if (ignoreError) {
                Logger.warn(`Invalid CompendiumCollection`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid CompendiumCollection`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the user from the supplied reference using the available world or pack data. */
    static getUserSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`User is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof User) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof User) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.users.get(targetTmp)) {
                targetTmp = game.users.get(targetTmp);
            } else if (!ignoreName && game.users.getName(targetTmp)) {
                targetTmp = game.users.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`User is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`User is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof User)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid User`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid User`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }

    /** Resolve the actor from the supplied reference using the available world or pack data. */
    static getActorSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Actor is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Actor) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Actor) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.actors.get(targetTmp)) {
                targetTmp = game.actors.get(targetTmp);
            } else if (!ignoreName && game.actors.getName(targetTmp)) {
                targetTmp = game.actors.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Actor is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Actor is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof Actor)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid Actor`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid Actor`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }

    /** Resolve the actor from the supplied reference, loading the document when necessary. */
    static async getActorAsync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Actor is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Actor) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Actor) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            if (game.actors.get(targetTmp)) {
                targetTmp = game.actors.get(targetTmp);
            } else if (!ignoreName && game.actors.getName(targetTmp)) {
                targetTmp = game.actors.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Actor is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Actor is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof Actor)) {
            if (ignoreError) {
                Logger.warn(`Invalid Actor`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid Actor`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the journal from the supplied reference using the available world or pack data. */
    static getJournalSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Journal is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof JournalEntry) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof JournalEntry) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.journal.get(targetTmp)) {
                targetTmp = game.journal.get(targetTmp);
            } else if (!ignoreName && game.journal.getName(targetTmp)) {
                targetTmp = game.journal.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Journal is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Journal is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof Journal)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid Journal`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid Journal`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }

    /** Resolve the journal from the supplied reference, loading the document when necessary. */
    static async getJournalAsync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Journal is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof JournalEntry) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof JournalEntry) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            if (game.journal.get(targetTmp)) {
                targetTmp = game.journal.get(targetTmp);
            } else if (!ignoreName && game.journal.getName(targetTmp)) {
                targetTmp = game.journal.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Journal is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Journal is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof JournalEntry)) {
            if (ignoreError) {
                Logger.warn(`Invalid Journal`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid Journal`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the macro from the supplied reference using the available world or pack data. */
    static getMacroSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Macro is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Macro) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Macro) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.macros.get(targetTmp)) {
                targetTmp = game.macros.get(targetTmp);
            } else if (!ignoreName && game.macros.getName(targetTmp)) {
                targetTmp = game.macros.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Macro is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Macro is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof Macro)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid Macro`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid Macro`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }

    /** Resolve the macro from the supplied reference, loading the document when necessary. */
    static async getMacroAsync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Macro is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Macro) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Macro) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            if (game.macros.get(targetTmp)) {
                targetTmp = game.macros.get(targetTmp);
            } else if (!ignoreName && game.macros.getName(targetTmp)) {
                targetTmp = game.macros.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Macro is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Macro is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof Macro)) {
            if (ignoreError) {
                Logger.warn(`Invalid Macro`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid Macro`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the scene from the supplied reference using the available world or pack data. */
    static getSceneSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Scene is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Scene) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Scene) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.scenes.get(targetTmp)) {
                targetTmp = game.scenes.get(targetTmp);
            } else if (!ignoreName && game.scenes.getName(targetTmp)) {
                targetTmp = game.scenes.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Scene is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Scene is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof Scene)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid Scene`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid Scene`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }

    /** Resolve the scene from the supplied reference, loading the document when necessary. */
    static async getSceneAsync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Scene is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Scene) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Scene) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            if (game.scenes.get(targetTmp)) {
                targetTmp = game.scenes.get(targetTmp);
            } else if (!ignoreName && game.scenes.getName(targetTmp)) {
                targetTmp = game.scenes.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Scene is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Scene is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof Scene)) {
            if (ignoreError) {
                Logger.warn(`Invalid Scene`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid Scene`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the item from the supplied reference using the available world or pack data. */
    static getItemSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Item is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Item) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Item) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.items.get(targetTmp)) {
                targetTmp = game.items.get(targetTmp);
            } else if (!ignoreName && game.items.getName(targetTmp)) {
                targetTmp = game.items.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Item is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Item is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof Item)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid Item`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid Item`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }

    /** Resolve the item from the supplied reference, loading the document when necessary. */
    static async getItemAsync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Item is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Item) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Item) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            if (game.items.get(targetTmp)) {
                targetTmp = game.items.get(targetTmp);
            } else if (!ignoreName && game.items.getName(targetTmp)) {
                targetTmp = game.items.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Item is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Item is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof Item)) {
            if (ignoreError) {
                Logger.warn(`Invalid Item`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid Item`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the playlist sound path from the supplied reference using the available world or pack data. */
    static getPlaylistSoundPathSync(target, ignoreError = false, _ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`PlaylistSound is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof PlaylistSound) {
            return targetTmp.path;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof PlaylistSound) {
            return targetTmp;
        }
        if (typeof targetTmp === "string" || targetTmp instanceof String) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            targetTmp = game.playlists.contents
                .flatMap((playlist) => playlist.sounds.contents)
                .find((playlistSound) => {
                    return playlistSound.id === targetTmp || playlistSound.name === targetTmp;
                });
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`PlaylistSound is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`PlaylistSound is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof PlaylistSound)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid PlaylistSound`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid PlaylistSound`, true, targetTmp);
        //   }
        // }
        return targetTmp.path;
    }

    /** Resolve the playlist sound path from the supplied reference, loading the document when necessary. */
    static async getPlaylistSoundPathAsync(target, ignoreError = false, _ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`PlaylistSound is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof PlaylistSound) {
            return targetTmp.path;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof PlaylistSound) {
            return targetTmp;
        }
        if (typeof targetTmp === "string" || targetTmp instanceof String) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            targetTmp = game.playlists.contents
                .flatMap((playlist) => playlist.sounds.contents)
                .find((playlistSound) => {
                    return playlistSound.id === targetTmp || playlistSound.name === targetTmp;
                });
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`PlaylistSound is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`PlaylistSound is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof PlaylistSound)) {
            if (ignoreError) {
                Logger.warn(`Invalid PlaylistSound`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid PlaylistSound`, true, targetTmp);
            }
        }
        return targetTmp.path;
    }

    /** Resolve the token from the supplied reference using the available world or pack data. */
    static getTokenSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Token is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Token) {
            return targetTmp;
        }
        if (targetTmp instanceof TokenDocument) {
            targetTmp = targetTmp?.object ?? targetTmp;
            return targetTmp;
        }
        if (targetTmp instanceof Actor) {
            if (targetTmp.token) {
                targetTmp = canvas.tokens.get(targetTmp.token);
            } else {
                targetTmp = targetTmp.prototypeToken;
            }
            if (!targetTmp) {
                if (ignoreError) {
                    Logger.warn(`Token is not found`, false, targetTmp);
                    return;
                } else {
                    throw Logger.error(`Token is not found`, true, targetTmp);
                }
            }
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }
        if (targetTmp instanceof Token) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            targetTmp = canvas.tokens?.placeables.find((t) => {
                return t.id === target;
            });
            if (!ignoreName) {
                targetTmp = canvas.tokens?.placeables.find((t) => {
                    return t.name === target;
                });
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Token is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Token is not found`, true, targetTmp);
            }
        }
        targetTmp = targetTmp?.token ?? targetTmp;
        if (targetTmp instanceof TokenDocument) {
            targetTmp = targetTmp?.object ?? targetTmp;
        }
        // Type checking
        // if (!(targetTmp instanceof Token)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid Token`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid Token`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }

    /** Resolve the roll table from the supplied reference using the available world or pack data. */
    static getRollTableSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`RollTable is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof RollTable) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof RollTable) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.tables.get(targetTmp)) {
                targetTmp = game.tables.get(targetTmp);
            } else if (!ignoreName && game.tables.getName(targetTmp)) {
                targetTmp = game.tables.getName(targetTmp);
            }
        }

        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`RollTable is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`RollTable is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof RollTable)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid RollTable`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid RollTable`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }

    /** Resolve the roll table from the supplied reference, loading the document when necessary. */
    static async getRollTableAsync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`RollTable is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof RollTable) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof RollTable) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            if (game.tables.get(targetTmp)) {
                targetTmp = game.tables.get(targetTmp);
            } else if (!ignoreName && game.tables.getName(targetTmp)) {
                targetTmp = game.tables.getName(targetTmp);
            }
        }

        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`RollTable is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`RollTable is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof RollTable)) {
            if (ignoreError) {
                Logger.warn(`Invalid RollTable`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid RollTable`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the folder from the supplied reference, loading the document when necessary. */
    static async getFolderAsync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Folder is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Folder) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Folder) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = await fromUuid(targetTmp);
        } else {
            if (game.folders.get(targetTmp)) {
                targetTmp = game.folders.get(targetTmp);
            } else if (!ignoreName && game.folders.getName(targetTmp)) {
                targetTmp = game.folders.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Folder is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Folder is not found`, true, targetTmp);
            }
        }
        // Type checking
        if (!(targetTmp instanceof Folder)) {
            if (ignoreError) {
                Logger.warn(`Invalid Folder`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Invalid Folder`, true, targetTmp);
            }
        }
        return targetTmp;
    }

    /** Resolve the folder from the supplied reference using the available world or pack data. */
    static getFolderSync(target, ignoreError = false, ignoreName = true) {
        let targetTmp = target;
        if (!targetTmp) {
            throw Logger.error(`Folder is undefined`, true, targetTmp);
        }
        if (targetTmp instanceof Folder) {
            return targetTmp;
        }
        // This is just a patch for compatibility with others modules
        if (targetTmp.document) {
            targetTmp = targetTmp.document;
        }
        if (targetTmp.uuid) {
            targetTmp = targetTmp.uuid;
        }

        if (targetTmp instanceof Folder) {
            return targetTmp;
        }
        if (RetrieveHelpers.stringIsUuid(targetTmp)) {
            targetTmp = fromUuidSync(targetTmp);
        } else {
            if (game.folders.get(targetTmp)) {
                targetTmp = game.folders.get(targetTmp);
            } else if (!ignoreName && game.folders.getName(targetTmp)) {
                targetTmp = game.folders.getName(targetTmp);
            }
        }
        if (!targetTmp) {
            if (ignoreError) {
                Logger.warn(`Folder is not found`, false, targetTmp);
                return;
            } else {
                throw Logger.error(`Folder is not found`, true, targetTmp);
            }
        }
        // Type checking
        // if (!(targetTmp instanceof Folder)) {
        //   if (ignoreError) {
        //     Logger.warn(`Invalid Folder`, false, targetTmp);
        //     return;
        //   } else {
        //     throw Logger.error(`Invalid Folder`, true, targetTmp);
        //   }
        // }
        return targetTmp;
    }
}
