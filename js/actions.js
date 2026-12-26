// Map the update parser's output (js/say.js) to a Stack action type for kit/stack-actions.js.
export const fromSay = (a) => a && [a.action === 'add_money' && a.account === 'cash' ? 'stack.add_cash' : 'stack.' + a.action, a];
