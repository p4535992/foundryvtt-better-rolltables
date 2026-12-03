import { CONSTANTS } from "../../constants/constants.js";
import Logger from "../../lib/Logger.js";
import { RetrieveHelpers } from "../../lib/retrieve-helpers.js";
import { CompendiumToRollTableDialog } from "./compendium-to-rollTable-dialog.js";
import { CompendiumToRollTableSpecialHarvestDialog } from "./compendium-to-rollTable-dialog-special-harvest-.js";

/**
 * @see https://gist.github.com/crazycalya/0cd20cd12b1a344d21302a794cb229ff
 * @see https://gist.github.com/p4535992/3151778781055a6f68281a0bfd8da1a2
 * @see https://www.reddit.com/r/FoundryVTT/comments/11lbjln/converting_a_compendium_into_a_rollable_table/
 */
export class CompendiumToRollTableHelpers {
    /**
     * Tested to work with FoundryVTT V11, direct compatibility with DnD5e & SFRPG. Thorough testing still required.
     */
    static async compendiumToRollTableWithDialog(compendiumName, { weightPredicate = null } = {}) {
        let allCompendiums;
        if (compendiumName) {
            const myPack = await RetrieveHelpers.getCompendiumCollectionAsync(compendiumName, true, false);
            if (!myPack) {
                Logger.warn(`No compendium found with id '${compendiumName}'`, true);
                return;
            }
            allCompendiums = [myPack];
        } else {
            allCompendiums = await game.packs.contents;
        }
        let itemTypes = await game.documentTypes.Item.sort();
        const documents = new CompendiumToRollTableDialog(allCompendiums, itemTypes, {
            weightPredicate: weightPredicate,
        }).render(true);
        return documents;
    }

    /**
     * Tested to work with FoundryVTT V11, direct compatibility with DnD5e & SFRPG. Thorough testing still required.
     */
    static async compendiumToRollTableWithDialogSpecialCaseHarvester({ weightPredicate = null } = {}) {
        if (!game.modules.get("harvester")?.active) {
            Logger.warn(`You must activate the module 'harvester'`, true);
            return;
        }
        const myPack = await RetrieveHelpers.getCompendiumCollectionAsync("harvester.harvest", false, false);
        let allCompendiums = [myPack];
        let itemTypes = await game.documentTypes.Item.sort();
        const documents = new CompendiumToRollTableSpecialHarvestDialog(
            allCompendiums,
            itemTypes,
            { weightPredicate },
        );
        return documents;
    }

    /** Create and normalize a weighted roll table from a pack's entries. */
    static async compendiumToRollTable(compendiumName, tableName, { weightPredicate = null } = {}) {
        const myPack = await RetrieveHelpers.getCompendiumCollectionAsync(compendiumName, true, false);
        const compendium = myPack;
        if (!compendium) {
            Logger.warn(
                game.i18n.format(`${CONSTANTS.MODULE_ID}.api.msg.compendiumNotFound`, { name: compendiumName }),
                true,
            );
            return;
        }

        let msg = {
            name: compendiumName,
            tableName: tableName,
            title: compendium.title ?? compendium.metadata.name,
            compendiumSize: (await compendium.getIndex()).size,
        };

        if (!msg.compendiumSize) {
            Logger.warn(game.i18n.format(`${CONSTANTS.MODULE_ID}.api.msg.compendiumEmpty`, msg), true);
            return;
        }

        Logger.info(game.i18n.format(`${CONSTANTS.MODULE_ID}.api.msg.startRolltableGeneration`, msg), true);

        const document = compendium
            .getDocuments()
            .then((compendiumItems) => {
                return compendiumItems.map((item) => ({
                    type: CONST.TABLE_RESULT_TYPES.COMPENDIUM,
                    documentCollection: compendium.collection,
                    documentId: item.id,
                    flags: { [CONSTANTS.MODULE_ID]: { [CONSTANTS.FLAGS.GENERIC_RESULT_UUID]: item.uuid } },
                    text: item.name,
                    img: item.thumbnail || item.img || CONFIG.RollTable.resultIcon,
                    weight: weightPredicate ? weightPredicate(item) : 1,
                    range: [1, 1],
                }));
            })
            .then((results) =>
                RollTable.create({
                    name: tableName,
                    results: results.filter((x) => x.weight !== 0), // remove empty results due to null weight
                }),
            )
            .then(async (rolltable) => {
                await rolltable.normalize();
                Logger.info(game.i18n.format(`${CONSTANTS.MODULE_ID}.api.msg.rolltableGenerationFinished`, msg), true);
                return rolltable;
            });
        return document;
    }
}
