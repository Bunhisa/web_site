// notices.js
(function ($) {
  'use strict';

  var API_URL = 'https://cms.bunhisa.com/api/content/items/notices';
  var PAGE_SIZE = 100;
  var REQUEST_TIMEOUT = 5000;

  var SORT_PARAM = JSON.stringify({ isPinned: -1, publishedAt: -1 });

  function pad2(num) {
    return (num < 10 ? '0' : '') + num;
  }

  function formatNoticeDate(notice) {
    var raw = notice && notice.publishedAt;
    if (raw) {
      var d = new Date(String(raw).replace(' ', 'T'));
      if (!isNaN(d.getTime())) {
        return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
      }
      return String(raw).slice(0, 10).replace(/-/g, '.');
    }
    if (notice && notice._created) {
      var cd = new Date(notice._created * 1000);
      return cd.getFullYear() + '.' + pad2(cd.getMonth() + 1) + '.' + pad2(cd.getDate());
    }
    return '';
  }

  function isSafeUrl(url) {
    if (!url) return '';
    if (/^(\/|\.\.?\/|#)/.test(url)) return url;
    if (/^\/\//.test(url)) return '';
    var normalized = url.replace(/[\u0000-\u0020]+/g, '');
    if (/^(https?:|mailto:|tel:)/i.test(normalized)) return url;
    if (normalized.indexOf(':') !== -1) return '';
    return url;
  }

  function trimTrailingBreaks(el) {
    while (
      el.lastChild &&
      el.lastChild.nodeType === 1 &&
      el.lastChild.tagName.toLowerCase() === 'br'
    ) {
      el.removeChild(el.lastChild);
    }
  }

  function appendSanitizedNode(sourceNode, targetParent) {
    if (sourceNode.nodeType === 3) {
      targetParent.appendChild(document.createTextNode(sourceNode.nodeValue));
      return;
    }
    if (sourceNode.nodeType !== 1) return;

    var tag = sourceNode.tagName.toLowerCase();

    if (/^(script|style|iframe|object|embed|form|input|textarea|select|button|svg|math|noscript)$/.test(tag)) {
      return;
    }

    if (tag === 'br') {
      targetParent.appendChild(document.createElement('br'));
      return;
    }

    if (/^(strong|b|em|i|u|s|del|mark|small|code|sub|sup)$/.test(tag)) {
      var inlineEl = document.createElement(tag);
      for (var i = 0; i < sourceNode.childNodes.length; i++) {
        appendSanitizedNode(sourceNode.childNodes[i], inlineEl);
      }
      targetParent.appendChild(inlineEl);
      return;
    }

    if (tag === 'a') {
      var rawHref = (sourceNode.getAttribute('href') || '').trim();
      var safeHref = isSafeUrl(rawHref);
      var linkContainer = safeHref ? document.createElement('a') : document.createDocumentFragment();

      if (safeHref) {
        linkContainer.setAttribute('href', safeHref);
        if (/^https?:\/\//i.test(safeHref)) {
          try {
            if (new URL(safeHref, window.location.href).origin !== window.location.origin) {
              linkContainer.setAttribute('target', '_blank');
              linkContainer.setAttribute('rel', 'noopener noreferrer');
            }
          } catch (e) {
            // URL解析に失敗した場合は属性を追加しない
          }
        }
      }

      for (var j = 0; j < sourceNode.childNodes.length; j++) {
        appendSanitizedNode(sourceNode.childNodes[j], linkContainer);
      }
      targetParent.appendChild(linkContainer);
      return;
    }

    if (/^(p|div|h[1-6]|li|tr|blockquote|pre)$/.test(tag)) {
      var hasContent =
        sourceNode.textContent.replace(/\u00a0/g, '').trim() !== '' ||
        sourceNode.querySelector('br') !== null;
      if (!hasContent) return;

      var parentTag = sourceNode.parentElement ? sourceNode.parentElement.tagName.toLowerCase() : '';
      var isFirstInLi = tag === 'p' && parentTag === 'li' && !sourceNode.previousElementSibling;

      if (targetParent.childNodes.length > 0 && !isFirstInLi) {
        var last = targetParent.lastChild;
        if (!(last && last.nodeType === 1 && last.tagName.toLowerCase() === 'br')) {
          targetParent.appendChild(document.createElement('br'));
        }
      }

      if (tag === 'li') {
        targetParent.appendChild(document.createTextNode('・'));
      }

      for (var k = 0; k < sourceNode.childNodes.length; k++) {
        appendSanitizedNode(sourceNode.childNodes[k], targetParent);
      }

      var lastAfter = targetParent.lastChild;
      if (lastAfter && !(lastAfter.nodeType === 1 && lastAfter.tagName.toLowerCase() === 'br')) {
        targetParent.appendChild(document.createElement('br'));
      }
      return;
    }

    for (var m = 0; m < sourceNode.childNodes.length; m++) {
      appendSanitizedNode(sourceNode.childNodes[m], targetParent);
    }
  }

  function buildNoticeBody(rawBody) {
    var dl = document.createElement('dl');
    if (!rawBody) return dl;

    var str = String(rawBody);

    if (!/<[a-z][\s\S]*>/i.test(str)) {
      var lines = str.replace(/\r\n/g, '\n').split('\n');
      for (var i = 0; i < lines.length; i++) {
        if (i > 0) dl.appendChild(document.createElement('br'));
        dl.appendChild(document.createTextNode(lines[i]));
      }
      return dl;
    }

    var doc = new DOMParser().parseFromString(str, 'text/html');
    for (var j = 0; j < doc.body.childNodes.length; j++) {
      appendSanitizedNode(doc.body.childNodes[j], dl);
    }
    trimTrailingBreaks(dl);
    return dl;
  }

  function renderNotices($box, items) {
    var $moreButton = $box.children('.button019').detach();
    var fragment = document.createDocumentFragment();

    if (!items || items.length === 0) {
      var emptyDl = document.createElement('dl');
      emptyDl.textContent = '現在お知らせはありません。';
      fragment.appendChild(emptyDl);
    } else {
      for (var i = 0; i < items.length; i++) {
        var notice = items[i];
        var dateTag = document.createElement(i === 0 ? 'ndt' : 'dt');
        dateTag.textContent = formatNoticeDate(notice);

        var titleTag = document.createElement('dd');
        titleTag.textContent = notice.title || '';

        var bodyTag = buildNoticeBody(notice.body);

        fragment.appendChild(dateTag);
        fragment.appendChild(titleTag);
        fragment.appendChild(bodyTag);
      }
    }

    $box.empty();
    $box[0].appendChild(fragment);
    if ($moreButton.length > 0) {
      $box.append($moreButton);
    }
  }

  function renderError($box) {
    var $moreButton = $box.children('.button019').detach();
    var titleTag = document.createElement('dd');
    titleTag.textContent = 'お知らせを取得できませんでした。';
    var bodyTag = document.createElement('dl');
    bodyTag.textContent = '時間をおいて再度お試しください。';

    $box.empty();
    $box[0].appendChild(titleTag);
    $box[0].appendChild(bodyTag);
    if ($moreButton.length > 0) {
      $box.append($moreButton);
    }
  }

  function requestPage(limit, skip) {
    return $.ajax({
      url: API_URL,
      method: 'GET',
      dataType: 'json',
      timeout: REQUEST_TIMEOUT,
      data: {
        sort: SORT_PARAM,
        limit: limit,
        skip: skip
      }
    });
  }

  function extractChunk(res) {
    if (Array.isArray(res)) {
      return { items: res, total: NaN };
    }
    var items = res && Array.isArray(res.data) ? res.data : [];
    var rawTotal = res && res.meta && res.meta.total != null ? Number(res.meta.total) : NaN;
    return {
      items: items,
      total: isFinite(rawTotal) ? rawTotal : NaN
    };
  }

  function fetchAllNotices(onSuccess, onError) {
    var accumulated = [];

    function loadNext(skip) {
      requestPage(PAGE_SIZE, skip)
        .done(function (res) {
          var chunk = extractChunk(res);
          accumulated = accumulated.concat(chunk.items);

          var reachedEnd =
            chunk.items.length === 0 ||
            chunk.items.length < PAGE_SIZE ||
            (isFinite(chunk.total) && accumulated.length >= chunk.total);

          if (reachedEnd) {
            onSuccess(accumulated);
          } else {
            loadNext(skip + chunk.items.length);
          }
        })
        .fail(onError);
    }

    loadNext(0);
  }

  $(function () {
    var $box = $('.infobox[data-notices-limit]');
    if ($box.length === 0) return;

    var limitAttr = $box.attr('data-notices-limit');

    if (limitAttr === 'all') {
      fetchAllNotices(
        function (items) {
          renderNotices($box, items);
        },
        function (xhr, status, err) {
          console.error('お知らせ取得エラー:', status, err);
          renderError($box);
        }
      );
    } else {
      var limit = parseInt(limitAttr, 10) || 3;
      requestPage(limit, 0)
        .done(function (res) {
          var chunk = extractChunk(res);
          renderNotices($box, chunk.items);
        })
        .fail(function (xhr, status, err) {
          console.error('お知らせ取得エラー:', status, err);
          renderError($box);
        });
    }
  });
})(jQuery);