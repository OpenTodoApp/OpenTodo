## 1. Android shell

- [x] 1.1 `AnswerWatch` and `ShellCache.answerDeadline`/`whenUnanswered`: an unanswered page is due, an answer or a newer page voids it, the copy opens before the launch screen's cap, without a copy the error screen follows, the copy never opens twice; verified by `AnswerWatchTest`
- [x] 1.2 `MainActivity` gives every page of the server sent to the network a deadline, voided by a visible page, a finished load, a redirect, an error or a certificate failure, and on the deadline stops the load and opens the copy or shows the error screen; verified by `make android` (CI's Android job)

## 2. Check

- [x] 2.1 `make openspec-validate`, `make docs` and `make docs-check`
