use serde::{Deserialize, Serialize};
use std::any::{Any, TypeId};
use std::collections::HashMap;
use std::marker::PhantomData;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::ipc::Channel;
use tokio::sync::Mutex;

type Payload = Arc<dyn Any + Send + Sync>;
type Deliver = Box<dyn Fn(Payload) -> bool + Send + Sync>;

struct Subscriber {
    webview: String,
    topic: &'static str,
    payload_type: TypeId,
    deliver: Deliver,
}

struct HubInner {
    subscribers: Mutex<HashMap<u64, Subscriber>>,
    next_id: AtomicU64,
}

/// Shared registry that broadcasts typed payloads to Tauri channels.
///
/// Each stream gets a typed [`Broadcaster`] over its own topic. Subscriptions
/// from every stream share one registry, so page load cleanup can drop all
/// channels for a webview in one place.
#[derive(Clone)]
pub struct StreamHub {
    inner: Arc<HubInner>,
}

impl Default for StreamHub {
    fn default() -> Self {
        Self::new()
    }
}

impl StreamHub {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(HubInner {
                subscribers: Mutex::new(HashMap::new()),
                next_id: AtomicU64::new(1),
            }),
        }
    }

    pub fn broadcaster<T>(&self, topic: &'static str) -> Broadcaster<T> {
        Broadcaster {
            hub: self.clone(),
            topic,
            marker: PhantomData,
        }
    }

    pub async fn forget_webview(&self, webview: &str) {
        let mut subscribers = self.inner.subscribers.lock().await;
        subscribers.retain(|_, subscriber| subscriber.webview != webview);
    }

    async fn subscribe<T>(
        &self,
        topic: &'static str,
        webview: String,
        channel: Channel<T>,
        initial: T,
    ) -> Result<StreamSubscription, String>
    where
        T: Clone + Send + Sync + Serialize + 'static,
    {
        channel
            .send(initial)
            .map_err(|error| format!("Could not start the live stream: {error}"))?;
        let id = self.inner.next_id.fetch_add(1, Ordering::Relaxed);
        let deliver: Deliver = Box::new(move |payload| {
            let Some(value) = payload.downcast_ref::<T>() else {
                return true;
            };
            channel.send(value.clone()).is_ok()
        });
        let mut subscribers = self.inner.subscribers.lock().await;
        subscribers.insert(
            id,
            Subscriber {
                webview,
                topic,
                payload_type: TypeId::of::<T>(),
                deliver,
            },
        );
        Ok(StreamSubscription { id })
    }

    async fn broadcast<T>(&self, topic: &'static str, payload: &T)
    where
        T: Clone + Send + Sync + Serialize + 'static,
    {
        let mut subscribers = self.inner.subscribers.lock().await;
        let payload: Payload = Arc::new(payload.clone());
        let payload_type = TypeId::of::<T>();
        let failed: Vec<u64> = subscribers
            .iter()
            .filter_map(|(&id, subscriber)| {
                if subscriber.topic != topic || subscriber.payload_type != payload_type {
                    return None;
                }
                (!(subscriber.deliver)(payload.clone())).then_some(id)
            })
            .collect();
        for id in failed {
            subscribers.remove(&id);
        }
    }

    pub(crate) async fn unsubscribe(&self, id: u64) {
        let mut subscribers = self.inner.subscribers.lock().await;
        subscribers.remove(&id);
    }
}

/// Typed handle for one stream topic.
pub struct Broadcaster<T> {
    hub: StreamHub,
    topic: &'static str,
    marker: PhantomData<fn() -> T>,
}

impl<T> Clone for Broadcaster<T> {
    fn clone(&self) -> Self {
        Self {
            hub: self.hub.clone(),
            topic: self.topic,
            marker: PhantomData,
        }
    }
}

impl<T> Broadcaster<T>
where
    T: Clone + Send + Sync + Serialize + 'static,
{
    pub async fn subscribe(
        &self,
        webview: &str,
        channel: Channel<T>,
        initial: &T,
    ) -> Result<StreamSubscription, String> {
        self.hub
            .subscribe(self.topic, webview.to_owned(), channel, initial.clone())
            .await
    }

    pub async fn broadcast(&self, payload: &T) {
        self.hub.broadcast(self.topic, payload).await;
    }
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamSubscription {
    pub id: u64,
}

#[derive(Clone, Debug, Deserialize)]
pub struct SubscriptionIdInput {
    pub id: u64,
}
