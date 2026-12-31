## ADDED Requirements

### Requirement: Chinese reminders and Traditional forms
Quick add SHALL read Chinese reminders when `zh` is among the active languages: 提前 followed by an offset and 提醒 (提前1小时提醒, 提前15分钟提醒, 提前半小时提醒, 提前1天提醒), an offset followed by 前提醒 or 前提醒我 (1小时前提醒我), 准时提醒, 到期时提醒 and 到点提醒 as a reminder at the due time, and a moment written either way round (明天9点提醒我, 提醒我明天9点). The recognised words SHALL leave the title, and the reminder SHALL resolve against the due date as in every other language. Traditional Chinese forms of the phrases already read SHALL parse as their Simplified forms do (每週一, 下週五, 12月5號, 後天, 兩個小時後), with the title keeping the user's own characters.

#### Scenario: Reminder before a meeting
- **WHEN** Chinese is active and the user types `明天下午3点开会提前1小时提醒`
- **THEN** the task is titled 开会, is due tomorrow at 15:00, and has a reminder one hour before

#### Scenario: Reminder at a moment
- **WHEN** the user types `买牛奶明天9点提醒我`
- **THEN** the task is titled 买牛奶 with a reminder tomorrow at 09:00

#### Scenario: Traditional repeat
- **WHEN** the user types `每週一買菜`
- **THEN** the task 買菜 repeats every Monday
