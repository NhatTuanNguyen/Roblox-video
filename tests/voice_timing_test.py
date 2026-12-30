"""Offline regression tests for the utterance tail and cut-time guard."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import numpy as np
from voice import trim,speech_tail_ratio,scene_pause

class VoiceTimingTest(unittest.TestCase):
 def test_quiet_final_phone_kept_with_release(self):
  sr=48000;t=np.arange(sr)/sr
  signal=(.5*np.sin(2*np.pi*200*t)).astype(np.float32)
  last=(.004*np.sin(2*np.pi*360*np.arange(sr//8)/sr)).astype(np.float32)
  wav=np.concatenate([np.zeros(sr//10),signal,np.zeros(sr//10),last,np.zeros(sr//2)])
  x=trim(wav,sr)
  self.assertGreaterEqual(len(x),len(signal)+sr//10+len(last)+sr//6)
 def test_endpoint_energy_is_detected(self):
  sr=48000;a=np.ones(sr,dtype=np.float32)*.2
  self.assertGreater(speech_tail_ratio(a,sr),.018)
  a[-sr//5:]=0
  self.assertLess(speech_tail_ratio(a,sr),.001)
 def test_narration_pause_and_final_hold(self):
  self.assertGreaterEqual(scene_pause('Nhảy lên số ba!'),.58)
  self.assertGreaterEqual(scene_pause('“Ai đang ở trong?”'),.58)
  self.assertGreaterEqual(scene_pause('Tôi chạy về nhà.'),.46)
  self.assertGreaterEqual(scene_pause('Hết.',True),.85)

if __name__=='__main__':unittest.main()
