"""냐키 AI 채팅 — Pro가 일본어를 물어보면 Claude Haiku가 냐키 말투로 답한다.

- model.py   : Anthropic을 부르는 곳. 테스트는 가짜 모델로 바꿔 끼운다(돈이 안 나간다).
- prompt.py  : 냐키가 누구고 어떻게 말하는지(시스템 프롬프트).
- tickets.py : 한 달 티켓 — 누가 쓸 수 있고, 몇 장 남았고, 언제 다시 차는지.
- routes.py  : POST /v1/ai/chat — 답을 글자가 생기는 대로 흘려보낸다.
"""
