import Logger from "../../lib/Logger.js";

/** Request Chartopia results for display in Foundry chat. */
export class BRTChartopiaHelpers {
    /** Reserved legacy entry point for importing Chartopia results. */
    static populateLocalRolltableFromChartopiaResults(_chartopiaId, _options) {}

    /** Request a roll from Chartopia and post its results to chat. */
    static rollRemoteRolltableFromChartopia(chartopiaId, options) {
        const API_ROOT = "https://chartopia.d12dev.com";
        const mult = options.multiple;

        Logger.info("Chartopia | loading...", true);

        fetch(`${API_ROOT}/api/charts/${chartopiaId}/roll/`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify({ mult: mult }),
        })
            .then((response) => {
                if (response.status === 403) {
                    Logger.error("Chartopia | Chart is inaccessible", true);
                } else if (response.status === 404) {
                    Logger.error("Chartopia | Chart does not exist", true);
                } else if (response.status === 429) {
                    Logger.warn("Chartopia | Too many rolls in a short space of time.", true);
                } else if (response.status === 201) {
                    let resultStr = "";
                    response.json().then((data) => {
                        Logger.info("Chartopia | results:", false, data.results);
                        data.results.forEach(function (result) {
                            // TODO REMEBER TO IMPORT THELIBRARY
                            // var resultAsMarkdown = marked.parse(result, { gfm: true, breaks: true });
                            let resultAsMarkdown = result;
                            // Success!
                            let whisper = options.gmOnly
                                ? game.users.filter((u) => u.isGM).map((u) => u.id)
                                : [];
                            let chatData = {
                                user: game.userId,
                                speaker: ChatMessage.getSpeaker(),
                                content: resultAsMarkdown,
                                whisper,
                            };
                            ChatMessage.create(chatData, {});
                            resultStr += `<div>${resultAsMarkdown}</div>`;
                        });
                        Logger.info("Chartopia | Loaded", false, resultStr);
                    });
                } else {
                    Logger.error(`Chartopia | Unexpected status code: ${response.status}`, true);
                }
            })
            .catch((data) => {
                Logger.error("Chartopia | Unknown error.", true, data);
            });
    }
}
