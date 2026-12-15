let apiPromise;

function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('YouTube controls unavailable'));
      };
      const timeout = setTimeout(fail, 12000);
      script.addEventListener('error', fail, { once: true });
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timeout);
        resolve(window.YT);
      };
      document.head.append(script);
    }).catch(error => {
      apiPromise = undefined;
      throw error;
    });
  }
  return apiPromise;
}

export function openPlayer(container, match, update) {
  let player;
  let ready = false;
  let closed = false;
  let unavailable = false;
  let clock;
  let readinessTimeout;
  const iframe = document.createElement('iframe');
  const url = new URL(`https://www.youtube.com/embed/${match.video}`);
  url.searchParams.set('start', match.start);
  url.searchParams.set('enablejsapi', '1');
  url.searchParams.set('playsinline', '1');
  url.searchParams.set('origin', window.location.origin);
  iframe.src = url.href;
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.title = `${match.name} match video, Field ${match.field}`;
  container.replaceChildren(iframe);

  let requestedPosition = match.start;
  const readTime = () => {
    if (!ready) return null;
    const time = player.getCurrentTime();
    const state = player.getPlayerState();
    if (state === -1 || state === 5 || state === 3 || !Number.isFinite(time)) return requestedPosition;
    return time;
  };
  const publish = () => update({ ready: true, time: readTime() });

  const showFallback = () => {
    if (closed) return;
    unavailable = true;
    ready = false;
    clearTimeout(readinessTimeout);
    clearInterval(clock);
    update({ ready: false, error: true });
  };
  readinessTimeout = setTimeout(showFallback, 15000);

  loadApi().then(YT => {
    if (closed || unavailable) return;
    player = new YT.Player(iframe, {
      events: {
        onReady() {
          if (closed || unavailable) return;
          clearTimeout(readinessTimeout);
          ready = true;
          publish();
          clock = setInterval(publish, 350);
        },
        onError: showFallback,
        onStateChange() {
          if (ready) publish();
        },
      },
    });
  }).catch(showFallback);

  return {
    readTime,
    seek(seconds) {
      if (!ready) return false;
      const duration = player.getDuration();
      requestedPosition = Math.max(0, duration > 0 ? Math.min(seconds, duration) : seconds);
      if (player.getPlayerState() === -1 || player.getPlayerState() === 5) {
        player.cueVideoById({ videoId: match.video, startSeconds: requestedPosition });
      } else {
        player.seekTo(requestedPosition, true);
      }
      publish();
      return true;
    },
    close() {
      closed = true;
      ready = false;
      clearTimeout(readinessTimeout);
      clearInterval(clock);
      player?.destroy();
      iframe.remove();
    },
  };
}
