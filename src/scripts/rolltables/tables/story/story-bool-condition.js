/** Compare Story definitions to quoted values. AND binds more tightly than OR. */
export class StoryBoolCondition {
    /**
     * Test equality or inequality against previously resolved Story definitions.
     * @param {string} expression Condition inside the IF parentheses.
     * @param {object} definitions Values from earlier definition lines.
     * @returns {boolean} Whether a complete, valid condition matches.
     */
    static evaluate(expression, definitions) {
        const input = expression.trim();
        const comparison = /\s*(?:(AND|OR)\s+)?([\w.-]+)\s*(==|!=)\s*"([^"]*)"\s*/iy;
        let position = 0;
        let group = true;
        let matchedGroup = false;
        while (position < input.length) {
            const match = comparison.exec(input);
            if (!match || Boolean(position) !== Boolean(match[1])) return false;
            const [, join, key, operator, expected] = match;
            if (join?.toUpperCase() === "OR") {
                matchedGroup ||= group;
                group = true;
            }
            const value = foundry.utils.getProperty(definitions, key);
            group &&= value != null && (operator === "==" ? String(value) === expected : String(value) !== expected);
            position = comparison.lastIndex;
        }
        return position > 0 && (matchedGroup || group);
    }
}
