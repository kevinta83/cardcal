; Tắt hẳn bản MeishiDesk đang chạy (kể cả bản nền ở khay) trước khi chép file mới,
; để cài đè luôn thay được file cũ thay vì để bản cũ chạy tiếp.
!macro NSIS_HOOK_PREINSTALL
  nsExec::Exec 'taskkill /F /T /IM saleshub.exe'
  Pop $0
  Sleep 1500
!macroend
