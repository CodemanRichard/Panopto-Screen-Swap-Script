// ==UserScript==
// @name         Press C to trigger actions instantly in sequence
// @namespace    http://tampermonkey.net/
// @version      2.4
// @description  Perform restore → swap → fullscreen strictly in sequence without delays
// @match        https://brown.hosted.panopto.com/Panopto/Pages/Viewer.aspx*
// @grant        none
// ==/UserScript==
(function() {
    'use strict';

    // 记录下次应该点击哪个视频的全屏（true = 主视频, false = 副视频）
    let clickPrimaryNext = true;

    // 模拟鼠标移动到多个位置,触发所有控制栏显示
    function triggerControlsDisplay() {
        // 获取主视频和副视频容器
        const primaryContainer = document.querySelector('#primaryPlayer') ||
                                document.querySelector('#primaryVideoContainer');
        const secondaryContainer = document.querySelector('.secondaryPlayer');

        const containers = [primaryContainer, secondaryContainer].filter(c => c);

        // 如果找不到具体容器，就在屏幕多个位置触发
        if (containers.length === 0) {
            containers.push(document.body);
        }

        containers.forEach(container => {
            if (!container) return;

            const rect = container.getBoundingClientRect();

            // 在容器的多个位置触发鼠标移动
            const positions = [
                { x: rect.left + 100, y: rect.top + 100 },      // 左上
                { x: rect.right - 100, y: rect.top + 100 },     // 右上
                { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, // 中心
            ];

            positions.forEach(pos => {
                const mousemove = new MouseEvent('mousemove', {
                    bubbles: true,
                    cancelable: true,
                    view: window,
                    clientX: pos.x,
                    clientY: pos.y
                });
                container.dispatchEvent(mousemove);
            });
        });

        // 额外在屏幕左上和右上也触发
        const screenPositions = [
            { x: 200, y: 200 },   // 屏幕左上
            { x: window.innerWidth - 200, y: 200 },  // 屏幕右上
        ];

        screenPositions.forEach(pos => {
            const mousemove = new MouseEvent('mousemove', {
                bubbles: true,
                cancelable: true,
                view: window,
                clientX: pos.x,
                clientY: pos.y
            });
            document.elementFromPoint(pos.x, pos.y)?.dispatchEvent(mousemove);
        });
    }

    // 等元素出现 + 可点击（优化版：更频繁检查，更快响应）
    function waitClickable(selector, timeout = 3000) {
        return new Promise((resolve, reject) => {
            const startTime = Date.now();
            let frameCount = 0;
            const check = () => {
                // 每3帧触发一次控制栏显示，减少触发频率
                if (frameCount % 3 === 0) {
                    triggerControlsDisplay();
                }
                frameCount++;

                const el = document.querySelector(selector);
                if (el && el.offsetParent !== null) {
                    resolve(el);
                } else if (Date.now() - startTime > timeout) {
                    reject(new Error(`Timeout waiting for ${selector}`));
                } else {
                    requestAnimationFrame(check);
                }
            };
            check();
        });
    }

    // 点击并等待动作完成（优化版：减少等待时间）
    async function clickAndReady(selector, waitTime = 150) {
        try {
            const btn = await waitClickable(selector);
            btn.click();
            console.log("Clicked:", selector);
            // 缩短等待时间
            await new Promise(resolve => setTimeout(resolve, waitTime));
            return true;
        } catch (error) {
            console.error("Error clicking", selector, error);
            return false;
        }
    }

    // 获取指定视频的全屏按钮（优化版：减少重复触发）
    function getFullscreenButton(isPrimary) {
        const selector = isPrimary
            ? '#primaryPlayer .full-screen-button'
            : '.secondaryPlayer .full-screen-button';

        console.log(`Looking for fullscreen button: ${selector}`);

        const btn = document.querySelector(selector);
        console.log(`Found button:`, btn, `Visible:`, btn?.offsetParent !== null);

        if (btn && btn.offsetParent !== null) {
            return btn;
        }
        return null;
    }

    document.addEventListener('keydown', async (e) => {
        if (e.key.toLowerCase() !== 'c') return;

        console.log(`Start action chain (will click ${clickPrimaryNext ? 'PRIMARY' : 'SECONDARY'} video fullscreen)`);

        // 初始触发一次
        triggerControlsDisplay();
        await new Promise(resolve => setTimeout(resolve, 50));

        // restore 按钮等待时间缩短
        await clickAndReady('.restore-screen-button', 100);

        // swap 按钮等待时间缩短
        await clickAndReady('.swap-streams-button', 150);

        // swap后只需短暂等待
        await new Promise(resolve => setTimeout(resolve, 150));
        triggerControlsDisplay();
        await new Promise(resolve => setTimeout(resolve, 100));

        // 根据当前状态选择点击哪个视频的全屏按钮
        const fullscreenBtn = getFullscreenButton(clickPrimaryNext);
        if (fullscreenBtn) {
            fullscreenBtn.click();
            console.log(`Clicked ${clickPrimaryNext ? 'PRIMARY' : 'SECONDARY'} video fullscreen button`);
        } else {
            console.error(`Could not find ${clickPrimaryNext ? 'PRIMARY' : 'SECONDARY'} video fullscreen button`);
        }

        // 切换状态，下次点击另一个视频
        clickPrimaryNext = !clickPrimaryNext;

        console.log(`All actions done! Next time will click ${clickPrimaryNext ? 'PRIMARY' : 'SECONDARY'} video`);
    });
})();