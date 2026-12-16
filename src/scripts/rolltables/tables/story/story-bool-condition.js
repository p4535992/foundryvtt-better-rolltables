/*
gender == "male" AND race == "human" OR x != "bla"

S:: = Expression
Expression:: = SubExpression
             | SubExpression ' AND ' Expression
             | SubExpression ' OR ' Expression
SubExpression:: = Definition '==' Value
                | Definition '!=' Value
Definition:: = [a-zA-Z]
Value:: = '"' [a-zA-Z] '"'
*/

/** Legacy condition evaluator for story definitions. */
export class StoryBoolCondition {
    /** Legacy condition placeholder. Currently accepts every expression. */
    evaluate() {
        return true;
    }
}
