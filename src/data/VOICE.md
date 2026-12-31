# 喊声

`voice-m.mp3`（东北大哥）、`voice-f.mp3`（东北老妹儿）和 `voice-x.mp3`（一群人喊「嘿」）都是用开源语音模型合成的，不是真人录音，也没有模仿任何一个真人。

| 模型 | 许可 | 用在哪 |
|---|---|---|
| Qwen3-TTS VoiceDesign（github.com/QwenLM/Qwen3-TTS） | Apache-2.0 | 大哥的 Perfect、Great、Cool |
| VoxCPM2（github.com/OpenBMB/VoxCPM） | Apache-2.0 | 其余的喊声 |

`voice.json` 记着每句话在第几秒、多长。要换声音：把新录音和 `cuts.json` 放进一个文件夹，运行 `tools/voice.py`，用法写在它开头。
