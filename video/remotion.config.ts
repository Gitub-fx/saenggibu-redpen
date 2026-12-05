import { Config } from '@remotion/cli/config';

// 영상 설정: 1920×1080, H.264, 화질 우선(crf 18)
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setCodec('h264');
Config.setCrf(18);
Config.setPixelFormat('yuv420p');
// 동시 렌더 수는 컴퓨터 코어 수에 맞춰 자동
