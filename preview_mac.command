#!/bin/bash
cd "$(dirname "$0")"
echo "서해중앙교회 성경찬송 PWA 로컬 서버를 시작합니다..."
echo "브라우저에서 http://localhost:8080 이 자동으로 열립니다."
echo "종료하려면 이 창에서 Ctrl+C 를 누르세요."
(sleep 1 && open "http://localhost:8080") &
python3 -m http.server 8080
