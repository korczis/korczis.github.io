+++
title = "Waiting for the right newline"
description = "A screen capture over USB failed now and then with \"unsupported wire type 4\". The protocol was fine. The program had started to listen a line early."
date = "2026-11-28"
template = "post.html"

[taxonomies]
tags = ["Tools", "Python", "Testing"]

[extra]
og_title = "Waiting for the right newline"
og_image = "og/blog-waiting-for-the-right-newline.png"
schema = "post"
terms = ["blog", "flipper-zero", "protobuf"]
keywords = ["Tools", "Testing", "Serial protocol", "Race condition", "RPC", "Tomas Korcak"]
+++
The [Flipper Zero](@/glossary/flipper-zero.md) talks over USB in two ways on the same wire. First it is a text console: you type a command, it echoes it and answers. One of the commands, `start_rpc_session`, switches the wire to binary [Protocol Buffers](@/glossary/protobuf.md) messages. From that moment no text is allowed.

I use this to capture the screen for documentation. It worked. And now and then it ended with:

```text
unsupported wire type 4
```

## Reading the error as data

Wire type 4 is a real thing in Protocol Buffers: the end of a group, a construct abandoned long ago. No sane device sends it. The parser was not looking at a message at all.

So what was it looking at? A message begins with its length and then the number and type of a field, packed in one byte. Take the byte for the letter `t` and unpack it the same way, and you get field 14, type 4. The letter before it, `s`, had been read as a length.

`s`, `t`. The first two letters of `start_rpc_session`. The parser had been fed the console's echo of my own command.

This is the part I enjoy. A nonsensical error from a binary parser is usually perfectly good text. Print the bytes, and they often spell out who is guilty.

## One newline too early

To get a clean start, the program sent Ctrl-C to end anything left running, then Enter, emptied the input, sent the command, and waited for a newline. The echo ends with a newline, and the binary stream begins right after it.

The assumption was that the next newline belongs to the echo. But Ctrl-C and Enter can each make the console draw a fresh prompt, and a prompt brings its own newline. Usually both arrived before the input was emptied. When the second one was late, it came *after*, and the program took its newline for the end of the echo. It started reading binary with the whole echo still on its way.

```python
# before: any newline will do
self._cli_until(b"\n")
```

The fix waits for the echo itself, the text of the command, and only then for the end of its line. Whatever arrives after that is kept, because it already belongs to the protocol.

## A test that is late on purpose

You cannot test this by running it a hundred times. It depends on when a prompt arrives, and on a quiet afternoon it always arrives in time.

The test has a fake device that sends the second prompt after the input has been emptied and hands over its bytes one line at a time, as the real wire does. Against the old code it fails every time. On the real device, twelve captures out of twelve then passed, which is good to know and proves much less than the fake.

## The rule

Never synchronise on a delimiter that others can send as well. A newline, an empty line or a prompt character says that *something* ended. Wait for a thing only your own request could have caused: the echo of your command, a number you sent, a token you made up. The same goes for logs in which a script looks for "done", and for web pages in which a test waits for any dialog to appear.

The fix is [commit ea87232](https://github.com/korczis/prismatic-flipperzero/commit/ea87232) of [Prismatic Pocket](@/work/prismatic-flipperzero.md).
