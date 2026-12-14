#!/usr/bin/env python3
"""Patch Slay the Spire (desktop-1.0.jar) with:
  - Configurable gold multiplier, starting potion slots (A11-aware), cards/turn, 3x campfire, unlimited flat shop purge, FTUE off
  - Resizable windowed mode (FitViewport + accurate mouse unprojection & controller cursor projection)

Usage:
    python patch_sts_jar.py /path/to/desktop-1.0.jar
    python patch_sts_jar.py --restore /path/to/desktop-1.0.jar
"""
import base64
import os
import shutil
import struct
import sys
import zipfile

PLAYER_CLASS = "com/megacrit/cardcrawl/characters/AbstractPlayer.class"
LAUNCHER_CLASS = "com/megacrit/cardcrawl/desktop/DesktopLauncher.class"
GAME_CLASS = "com/megacrit/cardcrawl/core/CardCrawlGame.class"
INPUT_CLASS = "com/megacrit/cardcrawl/helpers/input/InputHelper.class"
SHOP_CLASS = "com/megacrit/cardcrawl/shop/ShopScreen.class"
CAMPFIRE_UI_CLASS = "com/megacrit/cardcrawl/rooms/CampfireUI.class"
CAMPFIRE_SLEEP_CLASS = "com/megacrit/cardcrawl/vfx/campfire/CampfireSleepEffect.class"
CAMPFIRE_SMITH_CLASS = "com/megacrit/cardcrawl/vfx/campfire/CampfireSmithEffect.class"
TIP_TRACKER_CLASS = "com/megacrit/cardcrawl/helpers/TipTracker.class"
HELPER_CLASS = "sts/GoldMod.class"
HELPER_BYTES = base64.b64decode("yv66vgAAADQC2QoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCgAIAAkHAAoMAAsADAEAEGphdmEvbGFuZy9TdHJpbmcBAAdpbmRleE9mAQAEKEkpSQoADgAPBwAQDAARABIBAA5qYXZhL2xhbmcvTWF0aAEAA21pbgEABShJSSlJCgAIABQMABUAFgEACXN1YnN0cmluZwEAFihJSSlMamF2YS9sYW5nL1N0cmluZzsKAAgAGAwAGQAaAQAEdHJpbQEAFCgpTGphdmEvbGFuZy9TdHJpbmc7CQAcAB0HAB4MAB8AIAEAC3N0cy9Hb2xkTW9kAQALaW5pdGlhbGl6ZWQBAAFaBwAiAQAnY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9yb29tcy9DYW1wZmlyZVVJCAAkAQAHYnV0dG9ucwoAJgAnBwAoDAApACoBAA9qYXZhL2xhbmcvQ2xhc3MBABBnZXREZWNsYXJlZEZpZWxkAQAtKExqYXZhL2xhbmcvU3RyaW5nOylMamF2YS9sYW5nL3JlZmxlY3QvRmllbGQ7CgAsAC0HAC4MAC8AMAEAF2phdmEvbGFuZy9yZWZsZWN0L0ZpZWxkAQANc2V0QWNjZXNzaWJsZQEABChaKVYJABwAMgwAMwA0AQAUY2FtcGZpcmVCdXR0b25zRmllbGQBABlMamF2YS9sYW5nL3JlZmxlY3QvRmllbGQ7BwA2AQATamF2YS9sYW5nL1Rocm93YWJsZQoAHAA4DAA5ADoBAA5maW5kQ29uZmlnRmlsZQEAECgpTGphdmEvaW8vRmlsZTsIADwBAAdkZWZhdWx0CgA+AD8HAEAMAEEAQgEADGphdmEvaW8vRmlsZQEABmlzRmlsZQEAAygpWgoAPgBEDABFABoBAA9nZXRBYnNvbHV0ZVBhdGgHAEcBABZqYXZhL2lvL0J1ZmZlcmVkUmVhZGVyBwBJAQASamF2YS9pby9GaWxlUmVhZGVyCgBIAEsMAAUATAEAEShMamF2YS9pby9GaWxlOylWCgBGAE4MAAUATwEAEyhMamF2YS9pby9SZWFkZXI7KVYKAEYAUQwAUgAaAQAIcmVhZExpbmUKAAgAVAwAVQBCAQAHaXNFbXB0eQgAVwEAASMKAAgAWQwAWgBbAQAKc3RhcnRzV2l0aAEAFShMamF2YS9sYW5nL1N0cmluZzspWggAXQEAATsIAF8BAAFbCgAIAGEMABUAYgEAFShJKUxqYXZhL2xhbmcvU3RyaW5nOwoAHABkDABlAGYBABJzdHJpcElubGluZUNvbW1lbnQBACYoTGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwgAaAEAD2dvbGRfbXVsdGlwbGllcgoACABqDABrAFsBABBlcXVhbHNJZ25vcmVDYXNlCgBtAG4HAG8MAHAAcQEAEGphdmEvbGFuZy9Eb3VibGUBAAtwYXJzZURvdWJsZQEAFShMamF2YS9sYW5nL1N0cmluZzspRAZAj0AAAAAAAAkAHAB1DAB2AHcBAAptdWx0aXBsaWVyAQABRAgAeQEAFXN0YXJ0aW5nX3BvdGlvbl9zbG90cwoAewB8BwB9DAB+AH8BABFqYXZhL2xhbmcvSW50ZWdlcgEACHBhcnNlSW50AQAVKExqYXZhL2xhbmcvU3RyaW5nOylJCQAcAIEMAIIAgwEAE3N0YXJ0aW5nUG90aW9uU2xvdHMBAAFJCACFAQAOY2FyZHNfcGVyX3R1cm4JABwAhwwAiACDAQAMY2FyZHNQZXJUdXJuCACKAQANY2FtcGZpcmVfdXNlcwkAHACMDACNAIMBAAxjYW1wZmlyZVVzZXMIAI8BABR1bmxpbWl0ZWRfZmxhdF9wdXJnZQgAkQEABHRydWUIAJMBAAExCgAIAJUMAJYAlwEABmVxdWFscwEAFShMamF2YS9sYW5nL09iamVjdDspWgkAHACZDACaACABABJ1bmxpbWl0ZWRGbGF0UHVyZ2UIAJwBAAVmYWxzZQgAngEAATAIAKABABBkaXNhYmxlX3R1dG9yaWFsCQAcAKIMAKMAIAEAD2Rpc2FibGVUdXRvcmlhbAoARgClDACmAAYBAAVjbG9zZQoANQCoDACpAKoBAA1hZGRTdXBwcmVzc2VkAQAYKExqYXZhL2xhbmcvVGhyb3dhYmxlOylWCgA+AKwMAK0AOgEADWdldFBhcmVudEZpbGUIAK8BAA1zdHNfY2hlYXQubG9nCgA+ALEMAAUAsgEAIyhMamF2YS9pby9GaWxlO0xqYXZhL2xhbmcvU3RyaW5nOylWCgA+ALQMAAUAtQEAFShMamF2YS9sYW5nL1N0cmluZzspVgcAtwEAE2phdmEvaW8vUHJpbnRXcml0ZXIHALkBABJqYXZhL2lvL0ZpbGVXcml0ZXIKALgAuwwABQC8AQASKExqYXZhL2lvL0ZpbGU7WilWCgC2AL4MAAUAvwEAEyhMamF2YS9pby9Xcml0ZXI7KVYHAMEBABdqYXZhL2xhbmcvU3RyaW5nQnVpbGRlcgoAwAADCADEAQAfW1N0UyBNb2QgdjEuOF0gZ29sZF9tdWx0aXBsaWVyPQoAwADGDADHAMgBAAZhcHBlbmQBAC0oTGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nQnVpbGRlcjsKAMAAygwAxwDLAQAcKEQpTGphdmEvbGFuZy9TdHJpbmdCdWlsZGVyOwgAzQEAGCwgc3RhcnRpbmdfcG90aW9uX3Nsb3RzPQoAwADPDADHANABABwoSSlMamF2YS9sYW5nL1N0cmluZ0J1aWxkZXI7CADSAQARLCBjYXJkc19wZXJfdHVybj0IANQBABAsIGNhbXBmaXJlX3VzZXM9CADWAQAXLCB1bmxpbWl0ZWRfZmxhdF9wdXJnZT0KAMAA2AwAxwDZAQAcKFopTGphdmEvbGFuZy9TdHJpbmdCdWlsZGVyOwgA2wEAEywgZGlzYWJsZV90dXRvcmlhbD0IAN0BAAcgKGZyb20gCADfAQABKQoAwADhDADiABoBAAh0b1N0cmluZwoAtgDkDADlALUBAAdwcmludGxuCgC2AKUIAOgBAA1zdHNfY2hlYXQuaW5pCADqAQAMc3RzX2dvbGQuaW5pCgAmAOwMAO0A7gEAE2dldFByb3RlY3Rpb25Eb21haW4BACIoKUxqYXZhL3NlY3VyaXR5L1Byb3RlY3Rpb25Eb21haW47CgDwAPEHAPIMAPMA9AEAHmphdmEvc2VjdXJpdHkvUHJvdGVjdGlvbkRvbWFpbgEADWdldENvZGVTb3VyY2UBABwoKUxqYXZhL3NlY3VyaXR5L0NvZGVTb3VyY2U7CgD2APcHAPgMAPkA+gEAGGphdmEvc2VjdXJpdHkvQ29kZVNvdXJjZQEAC2dldExvY2F0aW9uAQAQKClMamF2YS9uZXQvVVJMOwoA/AD9BwD+DAD/AQABAAxqYXZhL25ldC9VUkwBAAV0b1VSSQEAECgpTGphdmEvbmV0L1VSSTsKAD4BAgwABQEDAQARKExqYXZhL25ldC9VUkk7KVYKAD4BBQwBBgBCAQALaXNEaXJlY3RvcnkKABwBCAwBCQAGAQAEaW5pdAoADgELDAEMAQ0BAAVyb3VuZAEABChEKUoFAAAAAH////8Df////woAHAESDAETAAwBAAVzY2FsZQkBFQEWBwEXDAEYAIMBADBjb20vbWVnYWNyaXQvY2FyZGNyYXdsL2NoYXJhY3RlcnMvQWJzdHJhY3RQbGF5ZXIBAARnb2xkCQEaARsHARwMAR0AgwEAKWNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY29yZS9DYXJkQ3Jhd2xHYW1lAQAKZ29sZEdhaW5lZAoADgEfDAEgABIBAANtYXgJARUBIgwBIwCDAQAObWFzdGVySGFuZFNpemUJARUBJQwBJgCDAQAMZ2FtZUhhbmRTaXplCQEVASgMASkBKgEAB3BvdGlvbnMBABVMamF2YS91dGlsL0FycmF5TGlzdDsJASwBLQcBLgwBLwCDAQAvY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9kdW5nZW9ucy9BYnN0cmFjdER1bmdlb24BAA5hc2NlbnNpb25MZXZlbAkBFQExDAEyAIMBAAtwb3Rpb25TbG90cwoBNAE1BwE2DAE3AAYBABNqYXZhL3V0aWwvQXJyYXlMaXN0AQAFY2xlYXIHATkBACljb20vbWVnYWNyaXQvY2FyZGNyYXdsL3BvdGlvbnMvUG90aW9uU2xvdAoBOAE7DAAFATwBAAQoSSlWCgE0AT4MAT8AlwEAA2FkZAoBFQFBDAFCAAYBABVhZGp1c3RQb3Rpb25Qb3NpdGlvbnMJASwBRAwBRQFGAQAGcGxheWVyAQAyTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY2hhcmFjdGVycy9BYnN0cmFjdFBsYXllcjsJARUBSAwBSQFKAQAKbWFzdGVyRGVjawEAKExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL2NhcmRzL0NhcmRHcm91cDsKAUwBTQcBTgwBTwFQAQAmY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jYXJkcy9DYXJkR3JvdXABABFnZXRQdXJnZWFibGVDYXJkcwEAKigpTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY2FyZHMvQ2FyZEdyb3VwOwoBTAFSDAFTAVQBABtnZXRHcm91cFdpdGhvdXRCb3R0bGVkQ2FyZHMBAFIoTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY2FyZHMvQ2FyZEdyb3VwOylMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jYXJkcy9DYXJkR3JvdXA7CgFMAVYMAVcBWAEABHNpemUBAAMoKUkJAVoBWwcBXAwBXQCDAQAmY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9zaG9wL1Nob3BTY3JlZW4BAAlwdXJnZUNvc3QKABwBXwwBYABCAQAaaGFzUmVtb3ZhYmxlUHVyZ2VhYmxlQ2FyZHMJAVoBYgwBYwAgAQAOcHVyZ2VBdmFpbGFibGUJASwBZQwBZgFnAQAKc2hvcFNjcmVlbgEAKExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3Nob3AvU2hvcFNjcmVlbjsJACEBaQwBagAgAQAGaGlkZGVuCQAcAWwMAW0AgwEAEGNhbXBmaXJlVXNlc0xlZnQJABwBbwwBcACDAQAQY2FtcGZpcmVVc2VzRG9uZQkAHAFyDAFzACABABVjYW1wZmlyZVBlbmRpbmdSZW9wZW4JABwBdQwBdgCDAQAUbGFzdENhbXBmaXJlRGVja1NpemUJABwBeAwBeQF6AQAWVVBHUkFERURfU01JVEhfRUZGRUNUUwEAD0xqYXZhL3V0aWwvU2V0OwsBfAE1BwF9AQANamF2YS91dGlsL1NldAoBLAF/DAGAAYEBAAtnZXRDdXJyUm9vbQEALSgpTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvcm9vbXMvQWJzdHJhY3RSb29tOwcBgwEAJWNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvcm9vbXMvUmVzdFJvb20KAYIBhQwBhgAGAQAMY3V0RmlyZVNvdW5kCgAsAYgMAYkBigEAA2dldAEAJihMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9PYmplY3Q7CgFMAYwMAY0BUAEAEmdldFVwZ3JhZGFibGVDYXJkcwgBjwEABU1pZGFzCgGRAZIHAZMMAZQAWwEAKGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvaGVscGVycy9Nb2RIZWxwZXIBAAxpc01vZEVuYWJsZWQKATQBlgwBlwGYAQAIaXRlcmF0b3IBABYoKUxqYXZhL3V0aWwvSXRlcmF0b3I7CwGaAZsHAZwMAZ0AQgEAEmphdmEvdXRpbC9JdGVyYXRvcgEAB2hhc05leHQLAZoBnwwBoAGhAQAEbmV4dAEAFCgpTGphdmEvbGFuZy9PYmplY3Q7BwGjAQA5Y29tL21lZ2Fjcml0L2NhcmRjcmF3bC91aS9jYW1wZmlyZS9BYnN0cmFjdENhbXBmaXJlT3B0aW9uBwGlAQAuY29tL21lZ2Fjcml0L2NhcmRjcmF3bC91aS9jYW1wZmlyZS9TbWl0aE9wdGlvbgkBFQGnDAGoASoBAAZyZWxpY3MHAaoBACtjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3JlbGljcy9BYnN0cmFjdFJlbGljCgGpAawMAa0BrgEAFGNhblVzZUNhbXBmaXJlT3B0aW9uAQA+KExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3VpL2NhbXBmaXJlL0Fic3RyYWN0Q2FtcGZpcmVPcHRpb247KVoJAaIBsAwBsQAgAQAGdXNhYmxlCgGkAbMMAbQAMAEAD3VwZGF0ZVVzYWJpbGl0eQkBggG2DAG3AbgBAApjYW1wZmlyZVVJAQApTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvcm9vbXMvQ2FtcGZpcmVVSTsJASwBugwBuwAgAQAKaXNTY3JlZW5VcAkBvQG+BwG/DAHAAcEBADNjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3Jvb21zL0Fic3RyYWN0Um9vbSRSb29tUGhhc2UBAApJTkNPTVBMRVRFAQA1TGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvcm9vbXMvQWJzdHJhY3RSb29tJFJvb21QaGFzZTsJAcMBxAcBxQwBxgHBAQApY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9yb29tcy9BYnN0cmFjdFJvb20BAAVwaGFzZQoAHAHIDAHJAcoBABZyZWZyZXNoQ2FtcGZpcmVCdXR0b25zAQAsKExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3Jvb21zL0NhbXBmaXJlVUk7KVoJAb0BzAwBzQHBAQAIQ09NUExFVEUKACEBzwwB0AAGAQAGcmVvcGVuCwF8AT4KAYIB0wwB1AAGAQAGZmFkZUluCwF8AdYMAdcAlwEABnJlbW92ZQoAHAHZDAHaAAYBABJvbkNhbXBmaXJlQ29tcGxldGUJACEB3AwB3QHeAQALdG91Y2hPcHRpb24BADtMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC91aS9jYW1wZmlyZS9BYnN0cmFjdENhbXBmaXJlT3B0aW9uOwkAIQHgDAHhACABABFzb21ldGhpbmdTZWxlY3RlZAkBLAHjDAHkAeUBAAtvdmVybGF5TWVudQEAKUxjb20vbWVnYWNyaXQvY2FyZGNyYXdsL2NvcmUvT3ZlcmxheU1lbnU7CQHnAegHAekMAeoB6wEAJ2NvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY29yZS9PdmVybGF5TWVudQEADXByb2NlZWRCdXR0b24BADFMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC91aS9idXR0b25zL1Byb2NlZWRCdXR0b247CgHtAe4HAe8MAfAABgEAL2NvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvdWkvYnV0dG9ucy9Qcm9jZWVkQnV0dG9uAQANaGlkZUluc3RhbnRseQkBTAHyDAHzASoBAAVncm91cAoBNAFWCQH2AfcHAfgMAfkB+gEAKWNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvaGVscGVycy9UaXBUcmFja2VyAQAEdGlwcwEAE0xqYXZhL3V0aWwvSGFzaE1hcDsJABwB/AwB/QH+AQAJRlRVRV9LRVlTAQATW0xqYXZhL2xhbmcvU3RyaW5nOwkCAAIBBwICDAIDAgQBABFqYXZhL2xhbmcvQm9vbGVhbgEABFRSVUUBABNMamF2YS9sYW5nL0Jvb2xlYW47CgIGAgcHAggMAgkCCgEAEWphdmEvdXRpbC9IYXNoTWFwAQADcHV0AQA4KExqYXZhL2xhbmcvT2JqZWN0O0xqYXZhL2xhbmcvT2JqZWN0OylMamF2YS9sYW5nL09iamVjdDsJAfYCDAwCDQCDAQAQZW5lcmd5VXNlQ291bnRlcgkB9gIPDAIQAIMBAAxyZWxpY0NvdW50ZXIJAhICEwcCFAwCFQCDAQAkY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jb3JlL1NldHRpbmdzAQADTV9XCQISAhcMAhgAgwEAA01fSAkBGgIaDAIbAhwBAAh2aWV3cG9ydAEALUxjb20vYmFkbG9naWMvZ2R4L3V0aWxzL3ZpZXdwb3J0L0ZpdFZpZXdwb3J0OwkCEgIeDAIfAIMBAAVXSURUSAkCEgIhDAIiAIMBAAZIRUlHSFQKAiQCJQcCJgwCJwIoAQArY29tL2JhZGxvZ2ljL2dkeC91dGlscy92aWV3cG9ydC9GaXRWaWV3cG9ydAEADWdldFdvcmxkV2lkdGgBAAMoKUYKAiQCKgwCKwIoAQAOZ2V0V29ybGRIZWlnaHQKAiQCLQwCLgIvAQAMc2V0V29ybGRTaXplAQAFKEZGKVYKAiQCMQwCMgIzAQAJZ2V0Q2FtZXJhAQAkKClMY29tL2JhZGxvZ2ljL2dkeC9ncmFwaGljcy9DYW1lcmE7CQI1AjYHAjcMAjgCOQEAIGNvbS9iYWRsb2dpYy9nZHgvZ3JhcGhpY3MvQ2FtZXJhAQAIcG9zaXRpb24BAB9MY29tL2JhZGxvZ2ljL2dkeC9tYXRoL1ZlY3RvcjM7CgI7AjwHAj0MAj4CPwEAHWNvbS9iYWRsb2dpYy9nZHgvbWF0aC9WZWN0b3IzAQADc2V0AQAkKEZGRilMY29tL2JhZGxvZ2ljL2dkeC9tYXRoL1ZlY3RvcjM7CgIkAkEMAkICQwEABnVwZGF0ZQEABihJSVopVgkCRQJGBwJHDAJIAkkBABRjb20vYmFkbG9naWMvZ2R4L0dkeAEABWlucHV0AQAYTGNvbS9iYWRsb2dpYy9nZHgvSW5wdXQ7CgIkAksMAkwBWAEADmdldFNjcmVlbldpZHRoCgIkAk4MAk8BWAEAD2dldFNjcmVlbkhlaWdodAoCJAJRDAJSAVgBAApnZXRTY3JlZW5YCgIkAlQMAlUBWAEACmdldFNjcmVlblkJABwCVwwCWAJZAQAJVE1QX01PVVNFAQAfTGNvbS9iYWRsb2dpYy9nZHgvbWF0aC9WZWN0b3IyOwsCWwJcBwJdDAJeAVgBABZjb20vYmFkbG9naWMvZ2R4L0lucHV0AQAEZ2V0WAsCWwJgDAJhAVgBAARnZXRZCgJjAmQHAmUMAj4CZgEAHWNvbS9iYWRsb2dpYy9nZHgvbWF0aC9WZWN0b3IyAQAjKEZGKUxjb20vYmFkbG9naWMvZ2R4L21hdGgvVmVjdG9yMjsKAiQCaAwCaQJqAQAJdW5wcm9qZWN0AQBAKExjb20vYmFkbG9naWMvZ2R4L21hdGgvVmVjdG9yMjspTGNvbS9iYWRsb2dpYy9nZHgvbWF0aC9WZWN0b3IyOwkCYwJsDAJtAm4BAAF4AQABRgoADgJwDAEMAnEBAAQoRilJCQJjAnMMAnQCbgEAAXkJAnYCdwcCeAwCeQCDAQAwY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9oZWxwZXJzL2lucHV0L0lucHV0SGVscGVyAQACbVgJAnYCewwCfACDAQACbVkJAkUCfgwCfwKAAQAIZ3JhcGhpY3MBABtMY29tL2JhZGxvZ2ljL2dkeC9HcmFwaGljczsLAoICgwcChAwChQFYAQAZY29tL2JhZGxvZ2ljL2dkeC9HcmFwaGljcwEACWdldEhlaWdodAkAHAKHDAKIAlkBAApUTVBfQ1VSU09SCgIkAooMAosCagEAB3Byb2plY3QLAlsCjQwCjgKPAQARc2V0Q3Vyc29yUG9zaXRpb24BAAUoSUkpVgZAFAAAAAAAAAoCYwADBwKUAQAVamF2YS91dGlsL1dlYWtIYXNoTWFwCgKTAAMKApcCmAcCmQwCmgKbAQAVamF2YS91dGlsL0NvbGxlY3Rpb25zAQANbmV3U2V0RnJvbU1hcAEAIChMamF2YS91dGlsL01hcDspTGphdmEvdXRpbC9TZXQ7CgKXAp0MAp4CnwEAD3N5bmNocm9uaXplZFNldAEAIChMamF2YS91dGlsL1NldDspTGphdmEvdXRpbC9TZXQ7CAKhAQAHTk9fRlRVRQgCowEACkNPTUJBVF9USVAIAqUBAAlCTE9DSyBUSVAIAqcBAAlQT1dFUl9USVAIAqkBAAtNX1BPV0VSX1RJUAgCqwEADkVORVJHWV9VU0VfVElQCAKtAQALU0hVRkZMRV9USVAIAq8BAApQT1RJT05fVElQCAKxAQAPQ0FSRF9SRVdBUkRfVElQCAKzAQAKSU5URU5UX1RJUAgCtQEACVJFTElDX1RJUAEAC01PRF9WRVJTSU9OAQASTGphdmEvbGFuZy9TdHJpbmc7AQANQ29uc3RhbnRWYWx1ZQgCugEAAzEuOAEACVNpZ25hdHVyZQEASkxqYXZhL3V0aWwvU2V0PExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3ZmeC9jYW1wZmlyZS9DYW1wZmlyZVNtaXRoRWZmZWN0Oz47AQAEQ29kZQEAD0xpbmVOdW1iZXJUYWJsZQEADVN0YWNrTWFwVGFibGUHAf4BAA5zY2FsZUZvclBsYXllcgEANihMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jaGFyYWN0ZXJzL0Fic3RyYWN0UGxheWVyO0kpSQEADG9uSW5pdFBsYXllcgEANShMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jaGFyYWN0ZXJzL0Fic3RyYWN0UGxheWVyOylWAQAKb25TaG9wSW5pdAEAKyhMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9zaG9wL1Nob3BTY3JlZW47KVYBAAtvblB1cmdlQ29zdAEAC29uUHVyZ2VEb25lAQAOb25DYW1wZmlyZUluaXQBABRvbkNhbXBmaXJlU2xlZXBTdGFydAEAF29uQ2FtcGZpcmVTbWl0aFVwZ3JhZGVkAQA8KExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3ZmeC9jYW1wZmlyZS9DYW1wZmlyZVNtaXRoRWZmZWN0OylWAQAXb25DYW1wZmlyZVNtaXRoQ29tcGxldGUBABBvbkNhbXBmaXJlVXBkYXRlAQAsKExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3Jvb21zL0NhbXBmaXJlVUk7KVYBABNvblRpcFRyYWNrZXJSZWZyZXNoAQAIb25SZXNpemUBAAhmaXhNb3VzZQEAHShMY29tL2JhZGxvZ2ljL2dkeC9JbnB1dDtJSSlWAQAIPGNsaW5pdD4BAApTb3VyY2VGaWxlAQAMR29sZE1vZC5qYXZhAQAMSW5uZXJDbGFzc2VzAQAJUm9vbVBoYXNlADEAHAACAAAAEQAZArYCtwABArgAAAACArkASgB2AHcAAABKAIIAgwAAAEoAiACDAAAASgCNAIMAAABKAJoAIAAAAEoAowAgAAAASgFtAIMAAABKAXAAgwAAAEoBcwAgAAAASgF2AIMAAAAKAB8AIAAAABoCWAJZAAAAGgKIAlkAAAAKADMANAAAABoBeQF6AAECuwAAAAICvAAaAf0B/gAAABcAAQAFAAYAAQK9AAAAHQABAAEAAAAFKrcAAbEAAAABAr4AAAAGAAEAAAAkAAoAZQBmAAECvQAAAJMAAwAEAAAAQioQI7YABzwqEDu2AAc9Aj4bmwAQHJsADBscuAANPqcAEhubAAgbPqcACRybAAUcPh2bAAwqAx22ABOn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")


# Exact JVM instruction byte lengths for fixed-length opcodes (0x00..0xC9, excluding AA/AB/C4)
_JVM_INSN_LEN = {
    **{op: 1 for op in (
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0x0D, 0x0E, 0x0F,
        0x1A, 0x1B, 0x1C, 0x1D, 0x1E, 0x1F, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x29,
        0x2A, 0x2B, 0x2C, 0x2D, 0x2E, 0x2F, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x3B, 0x3C, 0x3D, 0x3E,
        0x3F, 0x40, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4A, 0x4B, 0x4C, 0x4D, 0x4E,
        0x4F, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5A, 0x5B, 0x5C, 0x5D, 0x5E,
        0x5F, 0x60, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6A, 0x6B, 0x6C, 0x6D, 0x6E,
        0x6F, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7A, 0x7B, 0x7C, 0x7D, 0x7E,
        0x7F, 0x80, 0x81, 0x82, 0x83, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8A, 0x8B, 0x8C, 0x8D, 0x8E, 0x8F,
        0x90, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0xAC, 0xAD, 0xAE, 0xAF, 0xB0, 0xB1, 0xBE,
        0xBF, 0xC2, 0xC3,
    )},
    **{op: 2 for op in (0x10, 0x12, 0x15, 0x16, 0x17, 0x18, 0x19, 0x36, 0x37, 0x38, 0x39, 0x3A, 0xA9, 0xBC)},
    **{op: 3 for op in (
        0x11, 0x13, 0x14, 0x84, 0x99, 0x9A, 0x9B, 0x9C, 0x9D, 0x9E, 0x9F, 0xA0, 0xA1, 0xA2, 0xA3, 0xA4,
        0xA5, 0xA6, 0xA7, 0xA8, 0xB2, 0xB3, 0xB4, 0xB5, 0xB6, 0xB7, 0xB8, 0xBB, 0xBD, 0xC0, 0xC1, 0xC6, 0xC7,
    )},
    0xC5: 4,
    **{op: 5 for op in (0xB9, 0xBA, 0xC8, 0xC9)},
}


def _jvm_insn_size(code: bytes, pc: int) -> int:
    op = code[pc]
    if op in _JVM_INSN_LEN:
        return _JVM_INSN_LEN[op]
    if op == 0xAA:  # tableswitch
        aligned = (pc + 4) & ~3
        low, high = struct.unpack_from(">ii", code, aligned + 4)
        return (aligned - pc) + 12 + (high - low + 1) * 4
    if op == 0xAB:  # lookupswitch
        aligned = (pc + 4) & ~3
        npairs = struct.unpack_from(">i", code, aligned + 4)[0]
        return (aligned - pc) + 8 + npairs * 8
    if op == 0xC4:  # wide
        return 6 if code[pc + 1] == 0x84 else 4
    raise ValueError(f"Unknown JVM opcode {op:#x} at pc={pc}")


def parse_cp(data, off, cp_count):
    entries = [None]  # 1-indexed
    i = 1
    while i < cp_count:
        tag = data[off]
        start = off
        off += 1
        if tag == 1:  # Utf8
            ln = struct.unpack_from(">H", data, off)[0]
            off += 2 + ln
            entries.append((tag, data[start:off], data[start + 3:off].decode("utf-8", "replace")))
        elif tag in (3, 4):
            off += 4
            entries.append((tag, data[start:off], None))
        elif tag in (5, 6):
            off += 8
            entries.append((tag, data[start:off], None))
            entries.append(None)
            i += 1
        elif tag in (7, 8, 16, 19, 20):
            off += 2
            entries.append((tag, data[start:off], None))
        elif tag in (9, 10, 11, 12, 17, 18):
            off += 4
            entries.append((tag, data[start:off], None))
        elif tag == 15:
            off += 3
            entries.append((tag, data[start:off], None))
        else:
            raise ValueError(f"Unknown constant pool tag {tag} at {start}")
        i += 1
    return entries, off


def _append_methodref(new_cp_bytes, next_idx, cls_name, method_name, method_desc):
    def add_utf8(s):
        nonlocal next_idx
        b = s.encode("utf-8")
        new_cp_bytes.extend(struct.pack(">BH", 1, len(b)) + b)
        idx = next_idx
        next_idx += 1
        return idx

    def add_class(name_idx):
        nonlocal next_idx
        new_cp_bytes.extend(struct.pack(">BH", 7, name_idx))
        idx = next_idx
        next_idx += 1
        return idx

    def add_nat(name_idx, desc_idx):
        nonlocal next_idx
        new_cp_bytes.extend(struct.pack(">BHH", 12, name_idx, desc_idx))
        idx = next_idx
        next_idx += 1
        return idx

    def add_methodref(cls_idx, nat_idx):
        nonlocal next_idx
        new_cp_bytes.extend(struct.pack(">BHH", 10, cls_idx, nat_idx))
        idx = next_idx
        next_idx += 1
        return idx

    u_cls = add_utf8(cls_name)
    u_name = add_utf8(method_name)
    u_desc = add_utf8(method_desc)
    c_idx = add_class(u_cls)
    nat_idx = add_nat(u_name, u_desc)
    mref_idx = add_methodref(c_idx, nat_idx)
    return mref_idx, next_idx


def _skip_header_and_fields(cls_bytes, off):
    head_start = off
    off += 6  # access, this, super
    if_count = struct.unpack_from(">H", cls_bytes, off)[0]
    off += 2 + 2 * if_count
    fields_count = struct.unpack_from(">H", cls_bytes, off)[0]
    off += 2
    for _ in range(fields_count):
        off += 6
        ac = struct.unpack_from(">H", cls_bytes, off)[0]
        off += 2
        for _ in range(ac):
            _, alen = struct.unpack_from(">HI", cls_bytes, off)
            off += 6 + alen
    return cls_bytes[head_start:off], off


def _append_before_final_return(adata: bytes, cp: list, suffix: bytes, min_stack: int = 0) -> bytes:
    max_stack, max_locals, code_len = struct.unpack_from(">HHI", adata, 0)
    orig_code = adata[8:8 + code_len]
    assert orig_code[-1] == 0xB1, "Expected method to end with return (0xB1)"
    new_code = orig_code[:-1] + suffix
    delta = len(suffix) - 1
    if max_stack < min_stack:
        max_stack = min_stack

    pos = 8 + code_len
    ex_len = struct.unpack_from(">H", adata, pos)[0]
    ex_bytes = adata[pos + 2:pos + 2 + ex_len * 8]
    pos += 2 + ex_len * 8
    sub_count = struct.unpack_from(">H", adata, pos)[0]
    pos += 2
    new_subs = bytearray()
    for _ in range(sub_count):
        sname_idx, slen = struct.unpack_from(">HI", adata, pos)
        sname = cp[sname_idx][2]
        sdata = bytearray(adata[pos + 6:pos + 6 + slen])
        pos += 6 + slen
        if sname == "LocalVariableTable":
            cnt = struct.unpack_from(">H", sdata, 0)[0]
            for k in range(cnt):
                sp, ln = struct.unpack_from(">HH", sdata, 2 + k * 10)
                if sp + ln >= code_len:
                    struct.pack_into(">HH", sdata, 2 + k * 10, sp, ln + delta)
        new_subs.extend(struct.pack(">HI", sname_idx, len(sdata)) + sdata)

    return (
        struct.pack(">HHI", max_stack, max_locals, len(new_code))
        + new_code
        + struct.pack(">H", ex_len)
        + ex_bytes
        + struct.pack(">H", sub_count)
        + new_subs
    )


def patch_abstract_player_class(cls_bytes):
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE, "Not a valid Java class file"
    cp, off = parse_cp(cls_bytes, 10, cp_count)

    for e in cp:
        if e and e[0] == 1 and e[2] == "scaleForPlayer":
            return None  # Already patched

    new_cp_bytes = bytearray(cls_bytes[10:off])
    mref_scale, next_idx = _append_methodref(
        new_cp_bytes, cp_count, "sts/GoldMod", "scaleForPlayer", "(Lcom/megacrit/cardcrawl/characters/AbstractPlayer;I)I"
    )
    mref_init, next_idx = _append_methodref(
        new_cp_bytes, next_idx, "sts/GoldMod", "onInitPlayer", "(Lcom/megacrit/cardcrawl/characters/AbstractPlayer;)V"
    )

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched_gold = False
    patched_init = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name = cp[name_idx][2]
        m_desc = cp[desc_idx][2]
        off += 8
        is_gold = (m_name == "gainGold" and m_desc == "(I)V")
        is_init = (m_name == "initializeClass" and m_desc.endswith(")V"))
        body.extend(cls_bytes[m_start:off])

        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = cls_bytes[off + 6:off + 6 + alen]
            off += 6 + alen

            if is_gold and aname == "Code":
                max_stack, max_locals, code_len = struct.unpack_from(">HHI", adata, 0)
                orig_code = adata[8:8 + code_len]
                prefix = struct.pack(">BBBHB", 0x2A, 0x1B, 0xB8, mref_scale, 0x3C)  # aload_0; iload_1; invokestatic; istore_1
                delta = len(prefix)  # 6
                new_code = prefix + orig_code
                if max_stack < 2:
                    max_stack = 2

                pos = 8 + code_len
                ex_len = struct.unpack_from(">H", adata, pos)[0]
                pos += 2
                new_ex = bytearray()
                for _ in range(ex_len):
                    sp, ep, hp, ct = struct.unpack_from(">HHHH", adata, pos)
                    pos += 8
                    new_ex.extend(struct.pack(">HHHH", sp + delta, ep + delta, hp + delta, ct))

                sub_count = struct.unpack_from(">H", adata, pos)[0]
                pos += 2
                new_subs = bytearray()
                for _ in range(sub_count):
                    sname_idx, slen = struct.unpack_from(">HI", adata, pos)
                    sname = cp[sname_idx][2]
                    sdata = bytearray(adata[pos + 6:pos + 6 + slen])
                    pos += 6 + slen

                    if sname == "LineNumberTable":
                        cnt = struct.unpack_from(">H", sdata, 0)[0]
                        for k in range(cnt):
                            pc, ln = struct.unpack_from(">HH", sdata, 2 + k * 4)
                            struct.pack_into(">HH", sdata, 2 + k * 4, pc + delta if pc > 0 else 0, ln)
                    elif sname == "LocalVariableTable":
                        cnt = struct.unpack_from(">H", sdata, 0)[0]
                        for k in range(cnt):
                            sp, ln = struct.unpack_from(">HH", sdata, 2 + k * 10)
                            if sp == 0:
                                struct.pack_into(">HH", sdata, 2 + k * 10, 0, ln + delta)
                            else:
                                struct.pack_into(">HH", sdata, 2 + k * 10, sp + delta, ln)
                    elif sname == "StackMapTable":
                        cnt = struct.unpack_from(">H", sdata, 0)[0]
                        if cnt > 0:
                            ft = sdata[2]
                            if ft < 64:
                                new_ft = ft + delta
                                if new_ft < 64:
                                    sdata[2] = new_ft
                                else:
                                    sdata[2:3] = struct.pack(">BH", 251, new_ft)
                            elif 64 <= ft < 128:
                                new_off = (ft - 64) + delta
                                if new_off < 64:
                                    sdata[2] = 64 + new_off
                                else:
                                    sdata[2:3] = struct.pack(">BH", 247, new_off)
                            elif ft in (247, 248, 249, 250, 251, 252, 253, 254, 255):
                                cur_off = struct.unpack_from(">H", sdata, 3)[0]
                                struct.pack_into(">H", sdata, 3, cur_off + delta)

                    new_subs.extend(struct.pack(">HI", sname_idx, len(sdata)) + sdata)

                new_code_attr = (
                    struct.pack(">HHI", max_stack, max_locals, len(new_code))
                    + new_code
                    + struct.pack(">H", ex_len)
                    + new_ex
                    + struct.pack(">H", sub_count)
                    + new_subs
                )
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                patched_gold = True
            elif is_init and aname == "Code":
                suffix = struct.pack(">BBHB", 0x2A, 0xB8, mref_init, 0xB1)
                new_code_attr = _append_before_final_return(adata, cp, suffix, min_stack=1)
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                patched_init = True
            else:
                body.extend(struct.pack(">HI", aname_idx, alen) + adata)

    assert patched_gold, "Could not find AbstractPlayer.gainGold(I)V"
    assert patched_init, "Could not find AbstractPlayer.initializeClass(...)V"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_desktop_launcher_class(cls_bytes):
    """Set LwjglApplicationConfiguration.resizable = true (iconst_0 -> iconst_1)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)

    resizable_fref = None
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == 9:
            cls_idx, nat_idx = struct.unpack_from(">HH", e[1], 1)
            cname_idx = struct.unpack_from(">H", cp[cls_idx][1], 1)[0]
            fname_idx, fdesc_idx = struct.unpack_from(">HH", cp[nat_idx][1], 1)
            if (cp[cname_idx][2] == "com/badlogic/gdx/backends/lwjgl/LwjglApplicationConfiguration"
                    and cp[fname_idx][2] == "resizable" and cp[fdesc_idx][2] == "Z"):
                resizable_fref = idx
                break
    assert resizable_fref is not None, "Could not find LwjglApplicationConfiguration.resizable Fieldref"

    target_pat = struct.pack(">BBH", 0x03, 0xB5, resizable_fref)
    already_pat = struct.pack(">BBH", 0x04, 0xB5, resizable_fref)
    out = bytearray(cls_bytes)
    pos = out.find(target_pat, off)
    if pos == -1:
        if out.find(already_pat, off) != -1:
            return None
        raise AssertionError("Could not find `config.resizable = false` bytecode")
    out[pos] = 0x04
    return bytes(out)


def patch_card_crawl_game_class(cls_bytes):
    """Replace empty CardCrawlGame.resize(II)V with `GoldMod.onResize(w, h); return;`."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)

    for e in cp:
        if e and e[0] == 1 and e[2] == "onResize":
            if any(x and x[0] == 1 and x[2] == "sts/GoldMod" for x in cp):
                return None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    mref_idx, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onResize", "(II)V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name = cp[name_idx][2]
        m_desc = cp[desc_idx][2]
        off += 8
        is_target = (m_name == "resize" and m_desc == "(II)V")
        body.extend(cls_bytes[m_start:off])

        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = cls_bytes[off + 6:off + 6 + alen]
            off += 6 + alen

            if is_target and aname == "Code":
                max_stack, max_locals, code_len = struct.unpack_from(">HHI", adata, 0)
                new_code = struct.pack(">BBBHB", 0x1B, 0x1C, 0xB8, mref_idx, 0xB1)
                new_code_attr = (
                    struct.pack(">HHI", max(max_stack, 2), max(max_locals, 3), len(new_code))
                    + new_code
                    + struct.pack(">HH", 0, 0)
                )
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                patched = True
            else:
                body.extend(struct.pack(">HI", aname_idx, alen) + adata)

    assert patched, "Could not find CardCrawlGame.resize(II)V"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_input_helper_class(cls_bytes):
    """Append `GoldMod.fixMouse()` right before the final `return` of InputHelper.updateFirst()V."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)

    for e in cp:
        if e and e[0] == 1 and e[2] == "fixMouse":
            return None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    mref_idx, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "fixMouse", "()V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name = cp[name_idx][2]
        m_desc = cp[desc_idx][2]
        off += 8
        is_target = (m_name == "updateFirst" and m_desc == "()V")
        body.extend(cls_bytes[m_start:off])

        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = cls_bytes[off + 6:off + 6 + alen]
            off += 6 + alen

            if is_target and aname == "Code":
                suffix = struct.pack(">BHB", 0xB8, mref_idx, 0xB1)
                new_code_attr = _append_before_final_return(adata, cp, suffix)
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                patched = True
            else:
                body.extend(struct.pack(">HI", aname_idx, alen) + adata)

    assert patched, "Could not find InputHelper.updateFirst()V"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def _find_cp_ref(cp, tag, cls_name, mem_name, mem_desc):
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == tag:
            c_idx, nat_idx = struct.unpack_from(">HH", e[1], 1)
            cname = cp[struct.unpack_from(">H", cp[c_idx][1], 1)[0]][2]
            n_idx, d_idx = struct.unpack_from(">HH", cp[nat_idx][1], 1)
            if cname == cls_name and cp[n_idx][2] == mem_name and cp[d_idx][2] == mem_desc:
                return idx
    return None


def patch_cursor_position_calls(cls_bytes):
    """Replace 5-byte `invokeinterface Input.setCursorPosition:(II)V` with 5-byte `invokestatic GoldMod.setCursorPosition:(LInput;II)V; nop; nop`."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    if magic != 0xCAFEBABE:
        return None
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    imref = _find_cp_ref(cp, 11, "com/badlogic/gdx/Input", "setCursorPosition", "(II)V")
    if imref is None:
        return None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_set, next_idx = _append_methodref(
        new_cp_bytes, cp_count, "sts/GoldMod", "setCursorPosition", "(Lcom/badlogic/gdx/Input;II)V"
    )
    repl = struct.pack(">BHBB", 0xB8, m_set, 0x00, 0x00)

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    replaced_sites = 0

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = bytes(adata[8:8 + code_len])
                pc = 0
                while pc < code_len:
                    ilen = _jvm_insn_size(code, pc)
                    if code[pc] == 0xB9 and struct.unpack_from(">HBB", code, pc + 1) == (imref, 3, 0):
                        adata[8 + pc:8 + pc + 5] = repl
                        replaced_sites += 1
                    pc += ilen
                assert pc == code_len, "JVM instruction boundary mismatch"
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    if replaced_sites == 0:
        return None
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_shop_screen_class(cls_bytes):
    """Hook ShopScreen.init() (pre-mod cost clamp + 0-card check), purgeCard() (flat price), and updatePurge() (unlimited removal)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onShopInit":
            return None

    f_shop = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/dungeons/AbstractDungeon", "shopScreen", "Lcom/megacrit/cardcrawl/shop/ShopScreen;")
    f_avail = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/shop/ShopScreen", "purgeAvailable", "Z")
    assert f_shop is not None and f_avail is not None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_init, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onShopInit", "(Lcom/megacrit/cardcrawl/shop/ShopScreen;)V")
    m_cost, next_idx = _append_methodref(new_cp_bytes, next_idx, "sts/GoldMod", "onPurgeCost", "(I)I")
    m_done, next_idx = _append_methodref(new_cp_bytes, next_idx, "sts/GoldMod", "onPurgeDone", "()V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    p_init = p_cost = p_done = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "init" and m_desc.startswith("(Ljava/util/ArrayList;"):
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = struct.pack(">BBBH", 0x2A, 0x04, 0xB5, f_avail)  # aload_0; iconst_1; putfield purgeAvailable (5 bytes)
                idx = code.find(pat)
                assert idx != -1, "Could not find `this.purgeAvailable = true` in ShopScreen.init"
                adata[8 + idx:8 + idx + 5] = struct.pack(">BBHB", 0x2A, 0xB8, m_init, 0x00)
                p_init = True
            elif aname == "Code" and m_name == "purgeCard" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = bytes([0x10, 25, 0x60])  # bipush 25; iadd (3 bytes)
                idx = code.find(pat)
                assert idx != -1, "Could not find `bipush 25; iadd` in ShopScreen.purgeCard"
                adata[8 + idx:8 + idx + 3] = struct.pack(">BH", 0xB8, m_cost)
                p_cost = True
            elif aname == "Code" and m_name == "updatePurge" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = struct.pack(">BHBBH", 0xB2, f_shop, 0x03, 0xB5, f_avail)  # 7 bytes
                idx = code.find(pat)
                assert idx != -1, "Could not find `shopScreen.purgeAvailable = false` in ShopScreen.updatePurge"
                adata[8 + idx:8 + idx + 7] = struct.pack(">BHBBBB", 0xB8, m_done, 0, 0, 0, 0)
                p_done = True
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert p_init and p_cost and p_done, "Failed to patch ShopScreen"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_campfire_ui_class(cls_bytes):
    """Hook CampfireUI.<init>() (`onCampfireInit`) and CampfireUI.update() (`onCampfireUpdate`)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onCampfireInit":
            return None

    f_hidden = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/CampfireUI", "hidden", "Z")
    assert f_hidden is not None
    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_init, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onCampfireInit", "()V")
    m_upd, next_idx = _append_methodref(
        new_cp_bytes, next_idx, "sts/GoldMod", "onCampfireUpdate", "(Lcom/megacrit/cardcrawl/rooms/CampfireUI;)V"
    )

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    p_init = p_upd = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "<init>" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = struct.pack(">BBH", 0x03, 0xB3, f_hidden)  # iconst_0; putstatic hidden (4 bytes)
                idx = code.find(pat)
                assert idx != -1, "Could not find `hidden = false` in CampfireUI.<init>"
                adata[8 + idx:8 + idx + 4] = struct.pack(">BHB", 0xB8, m_init, 0x00)
                p_init = True
                body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)
            elif aname == "Code" and m_name == "update" and m_desc == "()V":
                suffix = struct.pack(">BBHB", 0x2A, 0xB8, m_upd, 0xB1)
                new_code_attr = _append_before_final_return(bytes(adata), cp, suffix, min_stack=1)
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                p_upd = True
            else:
                body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert p_init and p_upd, "Failed to patch CampfireUI"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_campfire_effect_class(cls_bytes):
    """Hook CampfireSleepEffect.<init>() (`onCampfireSleepStart`) and update() (`onCampfireComplete`)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onCampfireSleepStart":
            return None

    m_room = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/dungeons/AbstractDungeon", "getCurrRoom", "()Lcom/megacrit/cardcrawl/rooms/AbstractRoom;")
    f_comp = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase", "COMPLETE", "Lcom/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase;")
    f_phase = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/AbstractRoom", "phase", "Lcom/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase;")
    m_cut = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/rooms/RestRoom", "cutFireSound", "()V")
    c_rest = None
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == 7 and cp[struct.unpack_from(">H", e[1], 1)[0]][2] == "com/megacrit/cardcrawl/rooms/RestRoom":
            c_rest = idx
            break
    assert all(x is not None for x in (m_room, f_comp, f_phase, m_cut, c_rest))

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_start_sfx, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onCampfireSleepStart", "()V")
    m_done, next_idx = _append_methodref(new_cp_bytes, next_idx, "sts/GoldMod", "onCampfireComplete", "()V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    p_ctor = p_upd = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "<init>" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = bytes(adata[8:8 + code_len])
                pat_cut = struct.pack(">BHBHBH", 0xB8, m_room, 0xC0, c_rest, 0xB6, m_cut)  # 9 bytes
                idx_cut = code.find(pat_cut)
                assert idx_cut != -1, "Could not find cutFireSound in CampfireSleepEffect.<init>"
                adata[8 + idx_cut:8 + idx_cut + 9] = struct.pack(">BH", 0xB8, m_start_sfx) + bytes(6)
                p_ctor = True
            elif aname == "Code" and m_name == "update" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = struct.pack(">BHBHBH", 0xB8, m_room, 0xB2, f_comp, 0xB5, f_phase)  # 9 bytes
                idx = code.find(pat)
                assert idx != -1, "Could not find `getCurrRoom().phase = COMPLETE` in CampfireSleepEffect.update"
                adata[8 + idx:8 + idx + 9] = struct.pack(">BHBBBBBB", 0xB8, m_done, 0, 0, 0, 0, 0, 0)
                p_upd = True
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert p_ctor and p_upd, "Failed to patch CampfireSleepEffect"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_campfire_smith_effect_class(cls_bytes):
    """Hook CampfireSmithEffect.update() per-instance upgrade & completion (prevents cancel-then-quick-click race & early cutFireSound)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onCampfireSmithComplete":
            return None

    m_room = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/dungeons/AbstractDungeon", "getCurrRoom", "()Lcom/megacrit/cardcrawl/rooms/AbstractRoom;")
    f_comp = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase", "COMPLETE", "Lcom/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase;")
    f_phase = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/AbstractRoom", "phase", "Lcom/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase;")
    m_fade = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/rooms/RestRoom", "fadeIn", "()V")
    m_cut = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/rooms/RestRoom", "cutFireSound", "()V")
    c_rest = None
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == 7 and cp[struct.unpack_from(">H", e[1], 1)[0]][2] == "com/megacrit/cardcrawl/rooms/RestRoom":
            c_rest = idx
            break
    assert all(x is not None for x in (m_room, f_comp, f_phase, m_fade, m_cut, c_rest))

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_upg, next_idx = _append_methodref(
        new_cp_bytes, cp_count, "sts/GoldMod", "onCampfireSmithUpgraded", "(Lcom/megacrit/cardcrawl/vfx/campfire/CampfireSmithEffect;)V"
    )
    m_done, next_idx = _append_methodref(
        new_cp_bytes, next_idx, "sts/GoldMod", "onCampfireSmithComplete", "(Lcom/megacrit/cardcrawl/vfx/campfire/CampfireSmithEffect;)V"
    )

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "update" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = bytes(adata[8:8 + code_len])
                pat_fade = struct.pack(">BHBHBH", 0xB8, m_room, 0xC0, c_rest, 0xB6, m_fade)  # 9 bytes
                pat_done = struct.pack(">BHBHBHBHBHBH", 0xB8, m_room, 0xB2, f_comp, 0xB5, f_phase, 0xB8, m_room, 0xC0, c_rest, 0xB6, m_cut)  # 18 bytes
                idx_fade = code.find(pat_fade)
                idx_done = code.find(pat_done)
                assert idx_fade != -1 and idx_done != -1, "Could not find fadeIn/complete blocks in CampfireSmithEffect.update"
                adata[8 + idx_fade:8 + idx_fade + 9] = struct.pack(">BBH", 0x2A, 0xB8, m_upg) + bytes(5)
                adata[8 + idx_done:8 + idx_done + 18] = struct.pack(">BBH", 0x2A, 0xB8, m_done) + bytes(14)
                patched = True
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert patched, "Failed to patch CampfireSmithEffect.update"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_tip_tracker_class(cls_bytes):
    """Append `GoldMod.onTipTrackerRefresh()` right before the final `return` of TipTracker.refresh()V and reset()V."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onTipTrackerRefresh":
            return None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_ref, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onTipTrackerRefresh", "()V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    p_ref = p_rst = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = cls_bytes[off + 6:off + 6 + alen]
            off += 6 + alen
            if aname == "Code" and m_name in ("refresh", "reset") and m_desc == "()V":
                suffix = struct.pack(">BHB", 0xB8, m_ref, 0xB1)
                new_code_attr = _append_before_final_return(adata, cp, suffix)
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                if m_name == "refresh":
                    p_ref = True
                else:
                    p_rst = True
            else:
                body.extend(struct.pack(">HI", aname_idx, alen) + adata)

    assert p_ref and p_rst, "Failed to patch TipTracker.refresh/reset"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def main():
    args = sys.argv[1:]
    restore = False
    if args and args[0] == "--restore":
        restore = True
        args = args[1:]
    if len(args) != 1:
        print("Usage: python patch_sts_jar.py [--restore] <path_to_desktop-1.0.jar>")
        sys.exit(1)

    jar_path = args[0]
    bak_path = jar_path + ".bak"

    if restore:
        if not os.path.exists(bak_path):
            print(f"Backup not found: {bak_path}")
            sys.exit(1)
        shutil.copy2(bak_path, jar_path)
        print(f"Restored {jar_path} from {bak_path}")
        return

    overrides = {}
    with zipfile.ZipFile(jar_path, "r") as zin:
        specific = [
            (PLAYER_CLASS, patch_abstract_player_class),
            (LAUNCHER_CLASS, patch_desktop_launcher_class),
            (GAME_CLASS, patch_card_crawl_game_class),
            (INPUT_CLASS, patch_input_helper_class),
            (SHOP_CLASS, patch_shop_screen_class),
            (CAMPFIRE_UI_CLASS, patch_campfire_ui_class),
            (CAMPFIRE_SLEEP_CLASS, patch_campfire_effect_class),
            (CAMPFIRE_SMITH_CLASS, patch_campfire_smith_effect_class),
            (TIP_TRACKER_CLASS, patch_tip_tracker_class),
        ]
        for cname, fn in specific:
            res = fn(zin.read(cname))
            if res is not None:
                overrides[cname] = res

        for name in zin.namelist():
            if name.startswith("com/megacrit/cardcrawl/") and name.endswith(".class"):
                base_bytes = overrides[name] if name in overrides else zin.read(name)
                cur_patched = patch_cursor_position_calls(base_bytes)
                if cur_patched is not None:
                    overrides[name] = cur_patched

    if not overrides:
        print("All patches already applied! Updating sts/GoldMod.class only.")

    if not os.path.exists(bak_path):
        shutil.copy2(jar_path, bak_path)
        print(f"Created backup: {bak_path}")

    tmp_path = jar_path + ".tmp"
    with zipfile.ZipFile(jar_path, "r") as zin, zipfile.ZipFile(tmp_path, "w") as zout:
        for item in zin.infolist():
            if item.filename in overrides:
                zout.writestr(item, overrides[item.filename])
            elif item.filename == HELPER_CLASS:
                continue
            else:
                zout.writestr(item, zin.read(item.filename))
        zout.writestr(HELPER_CLASS, HELPER_BYTES, compress_type=zipfile.ZIP_DEFLATED)

    os.replace(tmp_path, jar_path)
    print(f"Successfully patched {jar_path} ({len(overrides)} class(es) + {HELPER_CLASS})!")
    print("Put sts_cheat.ini next to the jar to configure gold_multiplier, starting_potion_slots, and cards_per_turn.")


if __name__ == "__main__":
    main()
