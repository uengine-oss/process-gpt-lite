// The conversation under the work screen → the screen's output (change process-board-first-workitem-view). While the screen shows a step of
// this person's with a form, what they write in the case's conversation asks the agent to change that output (server lib/boards/work.js
// redraft): MainView's composer hands the words here, and the screen (WorkPanel) fills its form with the agent's values. Nothing is handed in.
let handler = null
export const setRedraft = (fn) => { handler = fn }
export const clearRedraft = (fn) => { if (handler === fn) handler = null }
export const redraftHandler = () => handler
