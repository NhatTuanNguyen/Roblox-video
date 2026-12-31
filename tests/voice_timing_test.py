"""Offline regression tests for the utterance tail and cut-time guard."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import numpy as np
from voice import trim,speech_tail_ratio,scene_pause
from speech_qa import Word,assess,normalized,normalized_whisper_word,spoken_form,strip_detached_tail,detached_onset,add_sentence_pauses,cut_guarded_utterance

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
 def test_reject_inserted_word_at_scene_start(self):
  text='Nam thấy mẹ đứng ngoài.'
  words=[Word(t,float(i)*.2,(i+1)*.2) for i,t in enumerate(normalized('Ảt Nam thấy mẹ đứng ngoài.'))]
  r=assess(text,words);self.assertFalse(r['ok']);self.assertEqual(r['extraHead'],['at'])
  self.assertTrue(assess(text,words[1:])['ok'])
 def test_detect_detached_onset_before_intended_word(self):
  sr=48000;t=np.arange(round(.08*sr))/sr;fragment=.2*np.sin(2*np.pi*250*t)
  body=.3*np.sin(2*np.pi*200*np.arange(sr//2)/sr)
  a=np.concatenate([np.zeros(sr//20),fragment,np.zeros(round(sr*.24)),body]).astype(np.float32)
  self.assertIsNotNone(detached_onset(a,sr,.37));self.assertIsNone(detached_onset(a,sr,.05))

 def test_whisper_ordinal_four_is_normalized_in_context(self):
  self.assertEqual(normalized('người thứ 4'),normalized('người thứ tư'))
  self.assertEqual(normalized_whisper_word(' 4,','thu'),['tu'])
  self.assertEqual(normalized_whisper_word(' 4,','so'),['bon'])
  self.assertEqual(normalized_whisper_word(' bốn','thu'),['bon'])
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

 def test_short_period_pause_inserted_in_quiet_valley(self):
  sr=48000;body=lambda sec: (np.sin(np.arange(round(sr*sec))*2*np.pi*200/sr)*.3).astype(np.float32)
  x=np.concatenate([body(.2),np.zeros(round(sr*.03),np.float32),body(.4),np.zeros(round(sr*.1),np.float32)])
  words=[Word('ra',.0,.2),Word('trung',.23,.43),Word('cu',.43,.63)]
  y,w,r=add_sentence_pauses(x,sr,'Ra. Chung cư.',words)
  self.assertEqual(len(r),1);self.assertFalse(r[0]['needsRetake']);self.assertAlmostEqual(r[0]['inserted'],.19,places=2);self.assertAlmostEqual(w[1].start,.42,places=2)
 def test_voiced_boundary_needs_retake_not_cut(self):
  sr=48000;x=(np.sin(np.arange(sr)*2*np.pi*200/sr)*.3).astype(np.float32)
  y,w,r=add_sentence_pauses(x,sr,'Ra. Cư.',[Word('ra',0,.5),Word('cu',.5,1.)]);self.assertTrue(r[0]['needsRetake']);np.testing.assert_array_equal(x,y)

 def test_guard_cut_preserves_reference_and_removes_continuation(self):
  sr=48000;wave=lambda n:(np.sin(np.arange(n)*2*np.pi*180/sr)*.3).astype(np.float32)
  x=np.concatenate([wave(round(.45*sr)),np.zeros(round(.25*sr),np.float32),wave(round(.5*sr))]);words=[Word('buoc',0,.2),Word('ra',.2,.45),Word('do',.7,.85),Word('la',.85,1),Word('dieu',1,1.1),Word('quan',1.1,1.15),Word('trong',1.15,1.2)]
  y,w,r=cut_guarded_utterance(x,sr,'Bước ra.','Đó là điều quan trọng.',words)
  self.assertTrue(r['ok']);self.assertEqual([z.token for z in w],['buoc','ra']);self.assertGreater(len(y)/sr,.45);self.assertLess(len(y)/sr,.7)
 def test_guard_rejects_short_final_word(self):
  sr=48000;data=np.zeros(sr,dtype=np.float32);words=[Word('ra',0,.1),Word('do',.4,.5),Word('la',.5,.6),Word('dieu',.6,.7),Word('quan',.7,.8),Word('trong',.8,.9)]
  y,w,r=cut_guarded_utterance(data,sr,'Ra.','Đó là điều quan trọng.',words);self.assertFalse(r['ok']);self.assertIn('short',r['reason'])

if __name__=='__main__':unittest.main()
