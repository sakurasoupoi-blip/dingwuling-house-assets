/**
 * 三维导览 · 宿主桥接（本文件为后加，不属于原始 v15 包）
 *
 * 作用：把「标注」变成可点击的入口 —— 点标注 = 点房屋，
 * 通过 postMessage 告诉父页面（台账主站）点的是哪一栋（按序号 seq 匹配）。
 *
 * 不改变原有三维交互：标注默认 pointer-events:none，这里只对可见标注放开；
 * 拖动超过 8px 视为旋转手势，不算点击。
 *
 * 父页面收到：{ type:'zhaozu-viewer', action:'labelClick', seq, name }
 */
(function () {
  'use strict';
  var layer = document.getElementById('labels');
  if (!layer) return;

  var st = document.createElement('style');
  st.textContent = [
    '#labels .lbl{pointer-events:auto;cursor:pointer;transition:border-color .12s ease,box-shadow .12s ease,transform .12s ease}',
    '#labels .lbl.off{pointer-events:none;cursor:default}',
    '#labels .lbl:hover{border-color:rgba(29,43,54,.5);box-shadow:0 6px 16px -6px rgba(14,28,40,.55);z-index:2}',
    '#labels .lbl:active{transform:translate(-50%,-100%) scale(.97)}',
    '#labels .lbl.below:active{transform:translate(-50%,0) scale(.97)}',
    /* 被台账页面嵌入时：标题卡与操作提示由主站承担，这里不重复占画面 */
    'html.embedded .brand,html.embedded .hint{display:none}',
    'html.embedded .tools{margin-left:auto}'
  ].join('');
  document.head.appendChild(st);

  // 嵌入态：父页面已有「总平面图 / 3D 导览」标题与切换，内部不再重复品牌块与提示语
  try {
    if (window.parent && window.parent !== window) {
      document.documentElement.classList.add('embedded');
      // 让三维页重新量一次界面占位（否则标注还会躲着已隐藏的标题块）
      setTimeout(function () {
        try { window.dispatchEvent(new Event('resize')); } catch (e) {}
      }, 60);
    }
  } catch (e) {}

  // 全屏按钮：嵌入态交给父页面做「覆盖层全屏」
  // 原生 Fullscreen API 在 iframe 里、尤其在 iOS Safari 上不可用（元素级全屏不支持），
  // 而且真全屏后父页面的房屋浮窗会被全屏层盖住，所以统一由主站接管。
  var embedded = false;
  try { embedded = !!(window.parent && window.parent !== window); } catch (e) {}
  var fsBtn = document.getElementById('fullscreen');
  if (fsBtn) {
    if (embedded) {
      fsBtn.onclick = null;                       // 顶掉原包的原生全屏
      fsBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        post({ type: 'zhaozu-viewer', action: 'fullscreen' });
      }, true);
    } else {
      // 独立打开时退回原生行为（原包已绑，这里只保证图标语义正确）
      document.addEventListener('fullscreenchange', function () {
        fsBtn.title = document.fullscreenElement ? '退出全屏' : '全屏';
      });
    }
  }

  var dx = 0, dy = 0;
  layer.addEventListener('pointerdown', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('.lbl') : null;
    if (!el) return;
    dx = e.clientX; dy = e.clientY;
  }, true);

  function post(payload) {
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage(payload, '*');
    } catch (e) {}
  }
  function lblOf(e) {
    return (e.target && e.target.closest) ? e.target.closest('.lbl') : null;
  }
  function seqOf(el) {
    var no = el.querySelector('.no');
    var m = no ? /(\d+)/.exec(no.textContent) : null;
    return m ? parseInt(m[1], 10) : 0;
  }

  // 桌面端：悬停标注 → 父页面弹出与二维一致的信息卡（手机端没有 hover，忽略）
  var canHover = false;
  try { canHover = window.matchMedia('(hover: hover)').matches; } catch (e) {}
  var hovering = null;
  if (canHover) {
    layer.addEventListener('pointerover', function (e) {
      var el = lblOf(e);
      if (!el || el.classList.contains('off') || el === hovering) return;
      var seq = seqOf(el);
      if (!seq) return;
      hovering = el;
      var r = el.getBoundingClientRect();
      post({ type: 'zhaozu-viewer', action: 'labelHover', seq: seq,
        rect: { left: r.left, top: r.top, width: r.width, height: r.height } });
    });
    layer.addEventListener('pointerout', function (e) {
      var el = lblOf(e);
      if (!el || el !== hovering) return;
      hovering = null;
      post({ type: 'zhaozu-viewer', action: 'labelLeave', seq: seqOf(el) });
    });
  }

  layer.addEventListener('click', function (e) {
    var el = lblOf(e);
    if (!el || el.classList.contains('off')) return;
    // 拖动（旋转/平移视角）后松手不算点击
    if (Math.abs(e.clientX - dx) > 8 || Math.abs(e.clientY - dy) > 8) return;

    var seq = seqOf(el);
    var nm = el.querySelector('.nm');
    if (!seq) return;
    var payload = {
      type: 'zhaozu-viewer',
      action: 'labelClick',
      seq: seq,
      name: nm ? nm.textContent : ''
    };
    if (window.parent !== window) {
      post(payload);
    } else {
      // 独立打开（非嵌入）时把序号写进 URL，便于排查
      try {
        var u = new URL(location.href);
        u.searchParams.set('seq', String(seq));
        history.replaceState(null, '', u.href);
      } catch (err2) {}
    }
  });
})();
