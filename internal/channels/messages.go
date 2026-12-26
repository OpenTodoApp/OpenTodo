package channels

import (
	"strings"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// Message is what a channel receives, rendered when the event is queued. It
// names the task and the actor only when the content policy allows it (design D4).
type Message struct {
	Event     string `json:"event"`
	Title     string `json:"title"`
	Body      string `json:"body"`
	URL       string `json:"url,omitempty"`
	TaskID    string `json:"taskId,omitempty"`
	PageID    string `json:"pageId,omitempty"`
	TaskTitle string `json:"taskTitle,omitempty"`
	ActorName string `json:"actorName,omitempty"`
	CreatedAt int64  `json:"createdAt"`
}

// Text keys of the message table.
const (
	txtReminder     = "reminder"
	txtAssigned     = "assigned"
	txtMentioned    = "mentioned"
	txtUnblocked    = "unblocked"
	txtPageReplied  = "page_replied"
	txtPageDone     = "page_completed"
	txtPageReopened = "page_reopened"
	// With content: the line under the task's title.
	txtReminderWith   = "reminder_with"
	txtAssignedBy     = "assigned_by"
	txtMentionedBy    = "mentioned_by"
	txtUnblockedWith  = "unblocked_with"
	txtPageRepliedBy  = "page_replied_by"
	txtPageDoneBy     = "page_completed_by"
	txtPageReopenedBy = "page_reopened_by"
	// A task assigned to the recipient completed or reopened by someone else
	// (assignee-notifications D5).
	txtCompleted   = "status_completed"
	txtReopened    = "status_reopened"
	txtCompletedBy = "status_completed_by"
	txtReopenedBy  = "status_reopened_by"
	txtRoutine     = "routine"
	// A rotating chore's turn passed to the recipient (chore-rotation D5).
	txtTurn     = "turn"
	txtTurnWith = "turn_with"
	// A routine's failed run (routines-editor D11): generic, and under its name.
	txtRoutineFailed     = "routine_failed"
	txtRoutineFailedWith = "routine_failed_with"
	txtTestTitle         = "test_title"
	txtTestBody          = "test_body"
	txtGuest             = "guest"
	maxTitleRunes        = 120
	maxBodyRunes         = 300
	genericMessageTitle  = "OpenTodo"
)

// texts holds every message in the app languages. {name} is the actor.
var texts = map[string]map[string]string{
	"en": {
		txtCompleted: "A task assigned to you was completed", txtReopened: "A task assigned to you was reopened",
		txtCompletedBy: "{name} completed this task", txtReopenedBy: "{name} reopened this task",
		txtTurn: "It's your turn on a task", txtTurnWith: "It's your turn",
		txtRoutine:       "A routine sent you a notice",
		txtRoutineFailed: "A routine failed", txtRoutineFailedWith: "It did not finish. Open the run to see why.",
		txtReminder: "A reminder is due", txtAssigned: "A task was assigned to you", txtMentioned: "You were mentioned",
		txtUnblocked: "A task you're assigned to is ready to start", txtPageReplied: "A guest replied on a task page",
		txtPageDone: "A guest completed a task page", txtPageReopened: "A guest reopened a task page",
		txtReminderWith: "Reminder", txtAssignedBy: "{name} assigned this task to you", txtMentionedBy: "{name} mentioned you",
		txtUnblockedWith: "Ready to start", txtPageRepliedBy: "{name} replied on the task page",
		txtPageDoneBy: "{name} completed the task on its page", txtPageReopenedBy: "{name} reopened the task on its page",
		txtTestTitle: "Test from OpenTodo", txtTestBody: "This channel works.", txtGuest: "A guest",
	},
	"ru": {
		txtCompleted: "Назначенная вам задача выполнена", txtReopened: "Назначенная вам задача снова открыта",
		txtCompletedBy: "{name} выполнил(а) эту задачу", txtReopenedBy: "{name} снова открыл(а) эту задачу",
		txtTurn: "Ваша очередь по задаче", txtTurnWith: "Ваша очередь",
		txtRoutine: "Рутина прислала вам уведомление", txtRoutineFailed: "Сбой рутины",
		txtRoutineFailedWith: "Она не завершилась. Откройте запуск, чтобы увидеть причину.", txtReminder: "Пора напомнить",
		txtAssigned: "Вам назначили задачу", txtMentioned: "Вас упомянули",
		txtUnblocked: "Назначенная вам задача готова к началу", txtPageReplied: "Гость ответил на странице задачи",
		txtPageDone: "Гость выполнил задачу на её странице", txtPageReopened: "Гость снова открыл задачу на её странице",
		txtReminderWith: "Напоминание", txtAssignedBy: "{name} назначил(а) вам эту задачу",
		txtMentionedBy: "{name} упомянул(а) вас", txtUnblockedWith: "Можно начинать",
		txtPageRepliedBy: "{name} ответил(а) на странице задачи", txtPageDoneBy: "{name} выполнил(а) задачу на её странице",
		txtPageReopenedBy: "{name} снова открыл(а) задачу на её странице", txtTestTitle: "Тест из OpenTodo",
		txtTestBody: "Этот канал работает.", txtGuest: "Гость",
	},
	"de": {
		txtCompleted: "Eine dir zugewiesene Aufgabe wurde erledigt", txtReopened: "Eine dir zugewiesene Aufgabe wurde wieder geöffnet",
		txtCompletedBy: "{name} hat diese Aufgabe erledigt", txtReopenedBy: "{name} hat diese Aufgabe wieder geöffnet",
		txtTurn: "Du bist bei einer Aufgabe an der Reihe", txtTurnWith: "Du bist an der Reihe",
		txtRoutine:       "Eine Routine hat dir eine Nachricht geschickt",
		txtRoutineFailed: "Eine Routine ist fehlgeschlagen", txtRoutineFailedWith: "Sie wurde nicht beendet. Öffne den Lauf, um den Grund zu sehen.",
		txtReminder: "Eine Erinnerung ist fällig", txtAssigned: "Dir wurde eine Aufgabe zugewiesen", txtMentioned: "Du wurdest erwähnt",
		txtUnblocked: "Eine dir zugewiesene Aufgabe kann beginnen", txtPageReplied: "Ein Gast hat auf einer Aufgabenseite geantwortet",
		txtPageDone: "Ein Gast hat eine Aufgabenseite erledigt", txtPageReopened: "Ein Gast hat eine Aufgabenseite wieder geöffnet",
		txtReminderWith: "Erinnerung", txtAssignedBy: "{name} hat dir diese Aufgabe zugewiesen", txtMentionedBy: "{name} hat dich erwähnt",
		txtUnblockedWith: "Kann beginnen", txtPageRepliedBy: "{name} hat auf der Aufgabenseite geantwortet",
		txtPageDoneBy: "{name} hat die Aufgabe auf ihrer Seite erledigt", txtPageReopenedBy: "{name} hat die Aufgabe auf ihrer Seite wieder geöffnet",
		txtTestTitle: "Test von OpenTodo", txtTestBody: "Dieser Kanal funktioniert.", txtGuest: "Ein Gast",
	},
	"fr": {
		txtCompleted: "Une tâche qui vous est attribuée a été terminée", txtReopened: "Une tâche qui vous est attribuée a été rouverte",
		txtCompletedBy: "{name} a terminé cette tâche", txtReopenedBy: "{name} a rouvert cette tâche",
		txtTurn: "C’est votre tour pour une tâche", txtTurnWith: "C’est votre tour",
		txtRoutine:       "Une routine vous a envoyé un avis",
		txtRoutineFailed: "Une routine a échoué", txtRoutineFailedWith: "Elle ne s’est pas terminée. Ouvrez l’exécution pour voir pourquoi.",
		txtReminder: "Un rappel arrive à échéance", txtAssigned: "Une tâche vous a été attribuée", txtMentioned: "Vous avez été mentionné",
		txtUnblocked: "Une tâche qui vous est attribuée peut commencer", txtPageReplied: "Un invité a répondu sur une page de tâche",
		txtPageDone: "Un invité a terminé une page de tâche", txtPageReopened: "Un invité a rouvert une page de tâche",
		txtReminderWith: "Rappel", txtAssignedBy: "{name} vous a attribué cette tâche", txtMentionedBy: "{name} vous a mentionné",
		txtUnblockedWith: "Peut commencer", txtPageRepliedBy: "{name} a répondu sur la page de la tâche",
		txtPageDoneBy: "{name} a terminé la tâche sur sa page", txtPageReopenedBy: "{name} a rouvert la tâche sur sa page",
		txtTestTitle: "Test d’OpenTodo", txtTestBody: "Ce canal fonctionne.", txtGuest: "Un invité",
	},
	"es": {
		txtCompleted: "Se completó una tarea asignada a ti", txtReopened: "Se reabrió una tarea asignada a ti",
		txtCompletedBy: "{name} completó esta tarea", txtReopenedBy: "{name} reabrió esta tarea",
		txtTurn: "Te toca una tarea", txtTurnWith: "Te toca a ti",
		txtRoutine:       "Una rutina te envió un aviso",
		txtRoutineFailed: "Una rutina falló", txtRoutineFailedWith: "No terminó. Abre la ejecución para ver por qué.",
		txtReminder: "Hay un recordatorio pendiente", txtAssigned: "Se te ha asignado una tarea", txtMentioned: "Te han mencionado",
		txtUnblocked: "Una tarea asignada a ti ya puede empezar", txtPageReplied: "Un invitado respondió en una página de tarea",
		txtPageDone: "Un invitado completó una página de tarea", txtPageReopened: "Un invitado reabrió una página de tarea",
		txtReminderWith: "Recordatorio", txtAssignedBy: "{name} te ha asignado esta tarea", txtMentionedBy: "{name} te ha mencionado",
		txtUnblockedWith: "Ya puede empezar", txtPageRepliedBy: "{name} respondió en la página de la tarea",
		txtPageDoneBy: "{name} completó la tarea en su página", txtPageReopenedBy: "{name} reabrió la tarea en su página",
		txtTestTitle: "Prueba de OpenTodo", txtTestBody: "Este canal funciona.", txtGuest: "Un invitado",
	},
	"ca": {
		txtCompleted: "S’ha completat una tasca que tens assignada", txtReopened: "S’ha reobert una tasca que tens assignada",
		txtCompletedBy: "{name} ha completat aquesta tasca", txtReopenedBy: "{name} ha reobert aquesta tasca",
		txtTurn: "Et toca una tasca", txtTurnWith: "Et toca a tu",
		txtRoutine:       "Una rutina t’ha enviat un avís",
		txtRoutineFailed: "Una rutina ha fallat", txtRoutineFailedWith: "No s’ha acabat. Obre l’execució per veure per què.",
		txtReminder: "Tens un recordatori pendent", txtAssigned: "T’han assignat una tasca", txtMentioned: "T’han mencionat",
		txtUnblocked: "Una tasca que tens assignada ja es pot començar", txtPageReplied: "Un convidat ha respost en una pàgina de tasca",
		txtPageDone: "Un convidat ha completat una pàgina de tasca", txtPageReopened: "Un convidat ha reobert una pàgina de tasca",
		txtReminderWith: "Recordatori", txtAssignedBy: "{name} t’ha assignat aquesta tasca", txtMentionedBy: "{name} t’ha mencionat",
		txtUnblockedWith: "A punt per començar", txtPageRepliedBy: "{name} ha respost a la pàgina de la tasca",
		txtPageDoneBy: "{name} ha completat la tasca a la seva pàgina", txtPageReopenedBy: "{name} ha reobert la tasca a la seva pàgina",
		txtTestTitle: "Prova d’OpenTodo", txtTestBody: "Aquest canal funciona.", txtGuest: "Un convidat",
	},
	"it": {
		txtCompleted: "Un’attività assegnata a te è stata completata", txtReopened: "Un’attività assegnata a te è stata riaperta",
		txtCompletedBy: "{name} ha completato questa attività", txtReopenedBy: "{name} ha riaperto questa attività",
		txtTurn: "Tocca a te per un’attività", txtTurnWith: "Tocca a te",
		txtRoutine:       "Una routine ti ha inviato un avviso",
		txtRoutineFailed: "Una routine non è riuscita", txtRoutineFailedWith: "Non è stata completata. Apri l’esecuzione per vedere perché.",
		txtReminder: "C’è un promemoria in scadenza", txtAssigned: "Ti è stata assegnata un’attività", txtMentioned: "Sei stato menzionato",
		txtUnblocked: "Un’attività assegnata a te può iniziare", txtPageReplied: "Un ospite ha risposto su una pagina dell’attività",
		txtPageDone: "Un ospite ha completato una pagina dell’attività", txtPageReopened: "Un ospite ha riaperto una pagina dell’attività",
		txtReminderWith: "Promemoria", txtAssignedBy: "{name} ti ha assegnato questa attività", txtMentionedBy: "{name} ti ha menzionato",
		txtUnblockedWith: "Può iniziare", txtPageRepliedBy: "{name} ha risposto sulla pagina dell’attività",
		txtPageDoneBy: "{name} ha completato l’attività sulla sua pagina", txtPageReopenedBy: "{name} ha riaperto l’attività sulla sua pagina",
		txtTestTitle: "Prova da OpenTodo", txtTestBody: "Questo canale funziona.", txtGuest: "Un ospite",
	},
	"pt": {
		txtCompleted: "Uma tarefa atribuída a você foi concluída", txtReopened: "Uma tarefa atribuída a você foi reaberta",
		txtCompletedBy: "{name} concluiu esta tarefa", txtReopenedBy: "{name} reabriu esta tarefa",
		txtTurn: "É a sua vez em uma tarefa", txtTurnWith: "É a sua vez",
		txtRoutine:       "Uma rotina enviou um aviso para você",
		txtRoutineFailed: "Uma rotina falhou", txtRoutineFailedWith: "Ela não terminou. Abra a execução para ver o motivo.",
		txtReminder: "Há um lembrete pendente", txtAssigned: "Uma tarefa foi atribuída a você", txtMentioned: "Você foi mencionado",
		txtUnblocked: "Uma tarefa atribuída a você já pode começar", txtPageReplied: "Um convidado respondeu em uma página de tarefa",
		txtPageDone: "Um convidado concluiu uma página de tarefa", txtPageReopened: "Um convidado reabriu uma página de tarefa",
		txtReminderWith: "Lembrete", txtAssignedBy: "{name} atribuiu esta tarefa a você", txtMentionedBy: "{name} mencionou você",
		txtUnblockedWith: "Já pode começar", txtPageRepliedBy: "{name} respondeu na página da tarefa",
		txtPageDoneBy: "{name} concluiu a tarefa na página dela", txtPageReopenedBy: "{name} reabriu a tarefa na página dela",
		txtTestTitle: "Teste do OpenTodo", txtTestBody: "Este canal funciona.", txtGuest: "Um convidado",
	},
	"zh": {
		txtCompleted: "分配给你的一项任务已完成", txtReopened: "分配给你的一项任务已重新打开",
		txtCompletedBy: "{name} 完成了这项任务", txtReopenedBy: "{name} 重新打开了这项任务",
		txtTurn: "轮到你处理一项任务", txtTurnWith: "轮到你了",
		txtRoutine:       "一个例程给你发来一条通知",
		txtRoutineFailed: "一个例程失败了", txtRoutineFailedWith: "它没有完成。打开这次运行以查看原因。",
		txtReminder: "有一条提醒到期", txtAssigned: "有一项任务分配给了你", txtMentioned: "有人提到了你",
		txtUnblocked: "分配给你的一项任务可以开始了", txtPageReplied: "有访客在任务页面回复",
		txtPageDone: "有访客完成了一个任务页面", txtPageReopened: "有访客重新打开了一个任务页面",
		txtReminderWith: "提醒", txtAssignedBy: "{name} 把这项任务分配给了你", txtMentionedBy: "{name} 提到了你",
		txtUnblockedWith: "可以开始", txtPageRepliedBy: "{name} 在任务页面回复了",
		txtPageDoneBy: "{name} 在页面上完成了这项任务", txtPageReopenedBy: "{name} 在页面上重新打开了这项任务",
		txtTestTitle: "来自 OpenTodo 的测试", txtTestBody: "这个频道可以正常使用。", txtGuest: "一位访客",
	},
	"nl": {
		txtCompleted: "Een taak die aan jou is toegewezen is voltooid", txtReopened: "Een taak die aan jou is toegewezen is opnieuw geopend",
		txtCompletedBy: "{name} heeft deze taak voltooid", txtReopenedBy: "{name} heeft deze taak opnieuw geopend",
		txtTurn: "Jij bent aan de beurt bij een taak", txtTurnWith: "Jij bent aan de beurt",
		txtRoutine:       "Een routine heeft je een bericht gestuurd",
		txtRoutineFailed: "Een routine is mislukt", txtRoutineFailedWith: "Deze is niet voltooid. Open de uitvoering om te zien waarom.",
		txtReminder: "Er is een geplande datum bereikt", txtAssigned: "Er is een taak aan je toegewezen", txtMentioned: "Je bent genoemd",
		txtUnblocked: "Een taak die aan jou is toegewezen kan beginnen", txtPageReplied: "Een gast heeft gereageerd op een taakpagina",
		txtPageDone: "Een gast heeft een taakpagina voltooid", txtPageReopened: "Een gast heeft een taakpagina opnieuw geopend",
		txtReminderWith: "Herinnering", txtAssignedBy: "{name} heeft deze taak aan jou toegewezen", txtMentionedBy: "{name} heeft je genoemd",
		txtUnblockedWith: "Kan beginnen", txtPageRepliedBy: "{name} heeft gereageerd op de taakpagina",
		txtPageDoneBy: "{name} heeft de taak op de pagina voltooid", txtPageReopenedBy: "{name} heeft de taak op de pagina opnieuw geopend",
		txtTestTitle: "Test van OpenTodo", txtTestBody: "Dit kanaal werkt.", txtGuest: "Een gast",
	},
	"tr": {
		txtCompleted: "Sana atanan bir görev tamamlandı", txtReopened: "Sana atanan bir görev yeniden açıldı",
		txtCompletedBy: "{name} bu görevi tamamladı", txtReopenedBy: "{name} bu görevi yeniden açtı",
		txtTurn: "Bir görevde sıra sende", txtTurnWith: "Sıra sende",
		txtRoutine:       "Bir rutin sana bildirim gönderdi",
		txtRoutineFailed: "Bir rutin başarısız oldu", txtRoutineFailedWith: "Tamamlanamadı. Nedenini görmek için çalıştırmayı aç.",
		txtReminder: "Bir hatırlatıcının zamanı geldi", txtAssigned: "Sana bir görev atandı", txtMentioned: "Senden bahsedildi",
		txtUnblocked: "Sana atanan bir görev başlamaya hazır", txtPageReplied: "Bir misafir görev sayfasına yanıt verdi",
		txtPageDone: "Bir misafir bir görev sayfasını tamamladı", txtPageReopened: "Bir misafir bir görev sayfasını yeniden açtı",
		txtReminderWith: "Hatırlatıcı", txtAssignedBy: "{name} bu görevi sana atadı", txtMentionedBy: "{name} senden bahsetti",
		txtUnblockedWith: "Başlamaya hazır", txtPageRepliedBy: "{name} görev sayfasına yanıt verdi",
		txtPageDoneBy: "{name} görevi sayfasında tamamladı", txtPageReopenedBy: "{name} görevi sayfasında yeniden açtı",
		txtTestTitle: "OpenTodo’dan test", txtTestBody: "Bu kanal çalışıyor.", txtGuest: "Bir misafir",
	},
	"pl": {
		txtCompleted: "Przypisane do ciebie zadanie zostało ukończone", txtReopened: "Przypisane do ciebie zadanie zostało ponownie otwarte",
		txtCompletedBy: "{name} ukończył(a) to zadanie", txtReopenedBy: "{name} ponownie otworzył(a) to zadanie",
		txtTurn: "Twoja kolej przy zadaniu", txtTurnWith: "Twoja kolej",
		txtRoutine:       "Rutyna wysłała ci komunikat",
		txtRoutineFailed: "Rutyna nie powiodła się", txtRoutineFailedWith: "Nie została ukończona. Otwórz uruchomienie, aby zobaczyć dlaczego.",
		txtReminder: "Czas na przypomnienie", txtAssigned: "Przypisano ci zadanie", txtMentioned: "Wspomniano o tobie",
		txtUnblocked: "Przypisane do ciebie zadanie jest gotowe do rozpoczęcia", txtPageReplied: "Gość odpowiedział na stronie zadania",
		txtPageDone: "Gość ukończył stronę zadania", txtPageReopened: "Gość ponownie otworzył stronę zadania",
		txtReminderWith: "Przypomnienie", txtAssignedBy: "{name} przypisał(a) ci to zadanie", txtMentionedBy: "{name} wspomniał(a) o tobie",
		txtUnblockedWith: "Gotowe do rozpoczęcia", txtPageRepliedBy: "{name} odpowiedział(a) na stronie zadania",
		txtPageDoneBy: "{name} ukończył(a) zadanie na jego stronie", txtPageReopenedBy: "{name} ponownie otworzył(a) zadanie na jego stronie",
		txtTestTitle: "Test z OpenTodo", txtTestBody: "Ten kanał działa.", txtGuest: "Gość",
	},
	"sv": {
		txtCompleted: "En uppgift som tilldelats dig har slutförts", txtReopened: "En uppgift som tilldelats dig har öppnats igen",
		txtCompletedBy: "{name} slutförde den här uppgiften", txtReopenedBy: "{name} öppnade den här uppgiften igen",
		txtTurn: "Det är din tur på en uppgift", txtTurnWith: "Det är din tur",
		txtRoutine:       "En rutin har skickat dig ett meddelande",
		txtRoutineFailed: "En rutin misslyckades", txtRoutineFailedWith: "Den slutfördes inte. Öppna körningen för att se varför.",
		txtReminder: "En påminnelse är aktuell", txtAssigned: "En uppgift har tilldelats dig", txtMentioned: "Du har nämnts",
		txtUnblocked: "En uppgift som tilldelats dig är redo att påbörjas", txtPageReplied: "En gäst svarade på en uppgiftssida",
		txtPageDone: "En gäst slutförde en uppgiftssida", txtPageReopened: "En gäst öppnade en uppgiftssida igen",
		txtReminderWith: "Påminnelse", txtAssignedBy: "{name} tilldelade dig den här uppgiften", txtMentionedBy: "{name} nämnde dig",
		txtUnblockedWith: "Redo att påbörjas", txtPageRepliedBy: "{name} svarade på uppgiftssidan",
		txtPageDoneBy: "{name} slutförde uppgiften på dess sida", txtPageReopenedBy: "{name} öppnade uppgiften igen på dess sida",
		txtTestTitle: "Test från OpenTodo", txtTestBody: "Den här kanalen fungerar.", txtGuest: "En gäst",
	},
	"uk": {
		txtCompleted: "Вам призначене завдання виконано", txtReopened: "Вам призначене завдання повторно відкрито",
		txtCompletedBy: "{name} виконав це завдання", txtReopenedBy: "{name} повторно відкрив це завдання",
		txtTurn: "Ваша черга виконувати завдання", txtTurnWith: "Ваша черга",
		txtRoutine:       "Ви отримали сповіщення від сценарію",
		txtRoutineFailed: "Не вдалося виконати сценарій", txtRoutineFailedWith: "Сценарій не завершився. Відкрийте запуск, щоб дізнатися причину.",
		txtReminder: "Нагадування має бути надіслано", txtAssigned: "Вам призначено завдання", txtMentioned: "Вас згадали",
		txtUnblocked: "Вам призначене завдання готове до початку", txtPageReplied: "Гість відповів на сторінці завдання",
		txtPageDone: "Гість завершив сторінку завдання", txtPageReopened: "Гість знову відкрив сторінку завдання",
		txtReminderWith: "Нагадування", txtAssignedBy: "{name} призначив вам це завдання", txtMentionedBy: "{name} згадав вас",
		txtUnblockedWith: "Готово до початку", txtPageRepliedBy: "{name} відповів на сторінці завдання",
		txtPageDoneBy: "{name} виконав завдання на своїй сторінці", txtPageReopenedBy: "{name} повторно відкрив завдання на своїй сторінці",
		txtTestTitle: "Тест від OpenTodo", txtTestBody: "Цей канал працює.", txtGuest: "Гість",
	},
}

func text(lang, key, name string) string {
	m := texts[lang]
	if m == nil {
		m = texts["en"]
	}
	v := m[key]
	if v == "" {
		v = texts["en"][key]
	}
	return strings.ReplaceAll(v, "{name}", name)
}

// clip shortens s to n runes on one line, with an ellipsis when cut.
func clip(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)
	return strings.TrimSpace(string(r[:n-1])) + "…"
}

// plain is a value that may leave the server: empty for ciphertext.
func plain(v string) string {
	if e2ee.IsCiphertext(v) {
		return ""
	}
	return v
}

// event is one notification before the content policy and the language apply.
type event struct {
	kind      string // an Events name
	key       string // the generic text key
	withKey   string // the text key under the task title, with content
	taskID    string
	pageID    string
	taskTitle string
	actorName string
	excerpt   string
	at        int64
	// ruleID and runID link a routine notice to its run.
	ruleID, runID string
}

// render applies the content policy and the channel's language. content says
// whether titles, names and excerpts may leave (include_titles on and the
// account not encrypted); ciphertext never does.
func (e event) render(lang, origin string, content bool) Message {
	m := Message{Event: e.kind, TaskID: e.taskID, PageID: e.pageID, CreatedAt: e.at}
	if origin != "" && e.taskID != "" {
		m.URL = origin + "/?task=" + e.taskID
	}
	if e.kind == EventRoutine {
		// A routine's notice: its name and the step's text, or the generic line.
		if origin != "" {
			m.URL = origin + "/routines/" + e.ruleID + "?run=" + e.runID
		}
		name, body := plain(e.taskTitle), plain(e.excerpt)
		if body == "" && e.withKey != "" {
			body = text(lang, e.withKey, "")
		}
		if !content || name == "" || body == "" {
			m.Title, m.Body = genericMessageTitle, text(lang, e.key, "")
			return m
		}
		m.Title, m.Body = clip(name, maxTitleRunes), clip(body, maxBodyRunes)
		return m
	}
	title, actor := plain(e.taskTitle), plain(e.actorName)
	if !content || title == "" {
		m.Title, m.Body = genericMessageTitle, text(lang, e.key, "")
		return m
	}
	m.TaskTitle, m.ActorName = clip(title, maxTitleRunes), clip(actor, maxTitleRunes)
	m.Title = m.TaskTitle
	name := m.ActorName
	if name == "" {
		name = text(lang, txtGuest, "")
	}
	m.Body = text(lang, e.withKey, name)
	if ex := plain(e.excerpt); ex != "" {
		m.Body += ": " + ex
	}
	m.Body = clip(m.Body, maxBodyRunes)
	return m
}

// testMessage is the message Send test delivers.
func testMessage(lang, origin string, at int64) Message {
	m := Message{Event: eventTest, Title: text(lang, txtTestTitle, ""), Body: text(lang, txtTestBody, ""), CreatedAt: at}
	if origin != "" {
		m.URL = origin + "/"
	}
	return m
}
