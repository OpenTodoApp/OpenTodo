## ADDED Requirements

### Requirement: Message text in its charset
The subject and the body of a message SHALL be read in the charset the message names for them, with the labels and decoders of the WHATWG Encoding standard that browsers use: UTF-8, the single-byte charsets (windows-125x, ISO-8859-x, KOI8) and the Japanese, Chinese and Korean charsets (Shift_JIS, EUC-JP, ISO-2022-JP, GBK, GB18030, Big5, EUC-KR). UTF-8 labelled US-ASCII SHALL stay UTF-8, and a part with an unknown charset SHALL be read as UTF-8. Bytes a charset leaves undefined SHALL become U+FFFD, so the title and description are always valid UTF-8. The task is written like any message's task, so offline devices receive the decoded text on their next sync and it converges as any other task.

#### Scenario: Japanese mail
- **WHEN** a message with the subject `=?ISO-2022-JP?B?GyRCMnE1RCRON28bKEI=?=` and a body in ISO-2022-JP arrives
- **THEN** the task is titled `会議の件` and its description holds the Japanese text

#### Scenario: Chinese and Korean mail
- **WHEN** messages arrive with bodies in GB2312, GBK, Big5 and EUC-KR, each naming its charset
- **THEN** each task's title and description read in Chinese or Korean characters, with no `�`

#### Scenario: Central European mail as before
- **WHEN** a message in windows-1250 or ISO-8859-2 arrives
- **THEN** its Czech letters read as they did before this change

#### Scenario: Unknown charset
- **WHEN** a message names the charset `x-unknown` and its body is UTF-8 with one invalid byte
- **THEN** the description is the UTF-8 text with that byte as `�`
