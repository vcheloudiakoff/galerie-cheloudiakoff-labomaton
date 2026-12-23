mod artist;
mod artwork;
mod contact;
mod edition;
mod event;
mod gallery;
mod lab;
mod media;
mod page;
mod post;
mod user;
mod waitlist;

pub use artist::*;
pub use artwork::*;
pub use contact::*;
pub use edition::*;
pub use event::*;
pub use gallery::*;
pub use lab::*;
pub use media::*;
pub use page::*;
pub use post::*;
pub use user::*;
pub use waitlist::*;

/// Pour les mises a jour : distingue un champ absent (`None`, inchange) d'un champ
/// envoye a `null` (`Some(None)`, a effacer).
pub(crate) fn nullable<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: serde::Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    serde::Deserialize::deserialize(deserializer).map(Some)
}
