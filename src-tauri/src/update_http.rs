//! Política única para o manifesto e o pacote. Nunca persistir a URL temporária.
use reqwest::{redirect::Policy, Url};
use std::sync::{Arc, Mutex};

const SOURCE: &str = "https://github.com";
const CDN: &str = "https://release-assets.githubusercontent.com";
const LATEST: &str = "/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json";
const RELEASE: &str = "/blackphoenix777/Oeste-Sombrio/releases/download/v";
const OBJECT: &str = "/github-production-release-asset/1454462930/";

fn origin(url: &Url, expected: &str) -> bool {
    url.origin().ascii_serialization() == expected
        && url.username().is_empty()
        && url.password().is_none()
        && url.fragment().is_none()
}

fn source(url: &Url) -> bool {
    origin(url, SOURCE) && url.query().is_none()
}

pub fn initial(url: &Url) -> bool {
    source(url) && url.path() == LATEST
}

fn tagged(url: &Url) -> Option<(&str, &str)> {
    if !source(url) {
        return None;
    }
    let (v, file) = url.path().strip_prefix(RELEASE)?.split_once('/')?;
    let mut parts = v.split('.');
    for _ in 0..3 {
        let n = parts.next()?;
        if n.parse::<u64>().ok()?.to_string() != n {
            return None;
        }
    }
    parts.next().is_none().then_some((v, file))
}

pub fn asset(url: &Url, version: &str) -> bool {
    tagged(url).is_some_and(|(v, file)| {
        v == version && file == format!("Dark.West.Character.Sheet_{v}_x64-setup.exe")
    })
}

// Contrato conservador a requalificar na distribuição oficial. Somente o
// objeto deste repositório e a disposição do arquivo desta transição.
fn object(url: &Url, file: &str) -> bool {
    if !origin(url, CDN) {
        return false;
    }
    let Some(id) = url.path().strip_prefix(OBJECT) else {
        return false;
    };
    if id.len() != 36
        || !id.bytes().enumerate().all(|(i, b)| match i {
            8 | 13 | 18 | 23 => b == b'-',
            _ => b.is_ascii_hexdigit(),
        })
    {
        return false;
    }
    let mut names = url
        .query_pairs()
        .filter(|(k, _)| k.eq_ignore_ascii_case("response-content-disposition"));
    matches!(names.next(), Some((_, v)) if v == format!("attachment; filename={file}"))
        && names.next().is_none()
}

#[derive(Clone, Default)]
pub struct Route(Arc<Mutex<Option<String>>>);

impl Route {
    pub fn matches(&self, version: &str) -> bool {
        self.0
            .lock()
            .is_ok_and(|v| v.as_deref().is_none_or(|x| x == version))
    }

    fn follow(&self, past: &[Url], next: &Url) -> bool {
        if past.contains(next) || past.len() > 2 {
            return false;
        }
        match past {
            [first] if initial(first) => {
                let Some((v, "latest.json")) = tagged(next) else {
                    return false;
                };
                let Ok(mut tag) = self.0.lock() else {
                    return false;
                };
                *tag = Some(v.to_owned());
                true
            }
            [first, release] if initial(first) => {
                matches!(tagged(release), Some((v, "latest.json")) if self.matches(v))
                    && object(next, "latest.json")
            }
            [start] => tagged(start)
                .is_some_and(|(v, file)| self.matches(v) && asset(start, v) && object(next, file)),
            _ => false,
        }
    }

    pub fn configure(&self, client: reqwest::ClientBuilder) -> reqwest::ClientBuilder {
        let route = self.clone();
        client
            .no_proxy()
            .referer(false)
            .redirect(Policy::custom(move |attempt| {
                if attempt.status().as_u16() == 302
                    && route.follow(attempt.previous(), attempt.url())
                {
                    attempt.follow()
                } else {
                    attempt.error("redirect outside update channel")
                }
            }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn historical_route_and_denials() {
        let parse = |s: &str| Url::parse(s).unwrap();
        let first = parse(&format!("{SOURCE}{LATEST}"));
        let tag = parse(&format!("{SOURCE}{RELEASE}1.4.10/latest.json"));
        let name = "Dark.West.Character.Sheet_1.4.10_x64-setup.exe";
        let exe = parse(&format!("{SOURCE}{RELEASE}1.4.10/{name}"));
        let edge = |file: &str| {
            parse(&format!("{CDN}{OBJECT}12345678-1234-1234-1234-123456789abc?response-content-disposition=attachment%3B%20filename%3D{file}"))
        };
        let r = Route::default();
        assert!(initial(&first) && asset(&exe, "1.4.10"));
        assert!(r.follow(&[first.clone()], &tag));
        let path = [first.clone(), tag.clone()];
        assert!(r.follow(&path, &edge("latest.json")));
        assert!(!r.matches("1.4.11"));
        assert!(r.follow(&[exe.clone()], &edge(name)));
        assert!(!r.follow(&[exe], &edge("latest.json")));
        assert!(!r.follow(&path, &first));
        assert!(!r.follow(&path, &edge(name)));
        assert!(!r.follow(
            &[first.clone(), tag.clone(), edge("latest.json")],
            &edge(name)
        ));
        for bad in [
            "http://github.com",
            "https://github.com.invalid",
            "https://user@github.com",
            "https://github.com:8443",
        ] {
            assert!(!initial(&parse(&format!("{bad}{LATEST}"))));
            assert!(!r.follow(&[first.clone()], &parse(&format!("{bad}{}", tag.path()))));
            assert!(!asset(
                &parse(&format!("{bad}{RELEASE}1.4.10/{name}")),
                "1.4.10"
            ));
        }
        for bad in [
            edge("latest.json").to_string().replace("1454462930", "1"),
            edge("latest.json").to_string().replace("https:", "http:"),
            format!("{}&response-content-disposition=x", edge("latest.json")),
        ] {
            assert!(!r.follow(&path, &parse(&bad)));
        }
    }
}
