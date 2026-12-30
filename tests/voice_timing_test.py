"""Offline regression tests for the utterance tail and cut-time guard."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import numpy as np
from voice import trim,speech_tail_ratio,scene_pause
from speech_qa import Word,assess,normalized,spoken_form,strip_detached_tail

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
  self.assertGreaterEqual(scene_pause('Nhảy lên số ba!'),.43)
  self.assertGreaterEqual(scene_pause('“Ai đang ở trong?”'),.43)
  self.assertGreaterEqual(scene_pause('Tôi chạy về nhà.'),.38)
  self.assertGreaterEqual(scene_pause('Hết.',True),.65)

 def test_qc_rejects_missing_ending_and_extra_tail(self):
  def heard(text):return [Word(t,0.,1.) for t in normalized(text)]
  line='Cả người Nam lạnh toát.'
  self.assertTrue(assess(line,heard(line))['ok'])
  self.assertFalse(assess(line,heard('Cả người Nam lạnh'))['ok'])
  self.assertFalse(assess(line,heard('Cả người Nam lạnh toát bệnh'))['ok'])
 def test_number_forms_and_sentence_ending(self):
  self.assertIn('ba mươi mốt',spoken_form('31 học sinh'))
  txt='Đồng hồ nhảy lên số ba! Mẹ bước ra.'
  self.assertTrue(assess(txt,[Word(t,0.,1.) for t in normalized('Đồng hồ nhảy lên số 3! Mẹ bước ra.')])['ok'])
  self.assertFalse(assess(txt,[Word(t,0.,1.) for t in normalized('Đồng hồ nhảy lên số. Mẹ bước ra.')])['ok'])

 def test_detached_fragment_after_verified_word_is_removed(self):
  sr=48000;body=np.sin(np.arange(sr)*2*np.pi*180/sr).astype(np.float32)*.4
  tail=np.sin(np.arange(sr//20)*2*np.pi*210/sr).astype(np.float32)*.012
  gap=np.zeros(sr//5,dtype=np.float32);fragment=np.sin(np.arange(sr//10)*2*np.pi*260/sr).astype(np.float32)*.09
  x=np.concatenate([body,tail,gap,fragment,np.zeros(sr//10,dtype=np.float32)])
  cleaned,report=strip_detached_tail(x,sr,1.04)
  self.assertIsNotNone(report);self.assertGreaterEqual(len(cleaned),len(body)+len(tail));self.assertLess(len(cleaned),len(body)+len(tail)+len(gap))
  np.testing.assert_array_equal(cleaned,x[:len(cleaned)])
 def test_continuous_release_not_mistaken_for_detached_fragment(self):
  sr=48000;t=np.arange(sr)/sr;body=(np.sin(2*np.pi*200*t)*np.linspace(.5,.002,sr)).astype(np.float32);x=np.concatenate([body,np.zeros(sr//4)])
  cleaned,report=strip_detached_tail(x,sr,.92)
  self.assertIsNone(report);np.testing.assert_array_equal(x,cleaned)

if __name__=='__main__':unittest.main()
