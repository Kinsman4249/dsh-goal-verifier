# Third-party notices

Original upstream code, prompts, and documentation by iBobby, and fork
modifications by Kinsman4249, are licensed under [MITNC-1.0](../LICENSE).
Third-party material retains its original copyright and license terms, including
when distributed in compiled form. MITNC-1.0 restrictions do not apply to the
upstream portions described below.

## DeepSeek Harness

Parts of [the Goal driver](../src/driver.ts), including continuation scheduling
and cancellation handling, are adapted from the
[DeepSeek Harness Goal round driver](https://github.com/deepseek-ai/deepseek-harness/blob/3c8592f5417a5cb74e52832ac656260f3a3b58ee/packages/goal/goal-round-driver/src/index.ts).
The [work summary request](../src/goal-compaction.ts) follows the
[Basic compaction request](https://github.com/deepseek-ai/deepseek-harness/blob/3c8592f5417a5cb74e52832ac656260f3a3b58ee/packages/compaction/compaction-basic/src/summarizer.ts)
from the same project. Its output budget follows the [DSH 0.4.0-rc.1 output cap](https://github.com/deepseek-ai/deepseek-harness/blob/a27af8b2726eccfcbdbffc1c79b5100248bb81bc/packages/compaction/compaction-basic/src/output-cap.ts). The upstream license follows.

```text
MIT License

Copyright (c) 2026 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
