# Design

Reminders are segmenter rules, like every other Chinese phrase: each match becomes English tokens (`remind me 1 hour before`, `remind me at due time`, `remind me tomorrow 09:00`) with the Chinese span, so chips, dismissals and resolution work as in any other language. No grammar change.

Traditional forms are folded character by character before matching (週→周, 後→后, 號→号, 個→个, 這→这, 兩→两, 時→时, 鐘→钟, 禮→礼, 點→点, 麼→么, 們→们), the same one-for-one trick as full-width digits, so positions never move and the title keeps the user's characters. Rejected: separate Traditional rules (duplicates every phrase) and a conversion table dependency (size, and only these characters occur in the phrases read).

No op field, no route, no environment variable. The segmenter is still loaded only when `zh` is active.
