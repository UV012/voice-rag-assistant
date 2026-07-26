import requests
from bs4 import BeautifulSoup, Tag
import json
import re

BASE_URL = "https://www.misspl.co.in/users/"
HEADERS = {"User-Agent": "Mozilla/5.0"}

def fetch_soup(page: str) -> BeautifulSoup:
    resp = requests.get(BASE_URL + page, headers=HEADERS)
    resp.raise_for_status()
    return BeautifulSoup(resp.text, "html.parser")

def scrape_home_services(soup: BeautifulSoup) -> list[dict]:
    services = []
    cards = soup.find_all("div", class_="service-card")

    for card in cards:
        title_tag = card.find("h4")
        title = title_tag.get_text(strip=True) if isinstance(title_tag, Tag) else ""

        desc_tag = card.find("p")
        short_description = (
            " ".join(desc_tag.get_text(" ", strip=True).split())
            if isinstance(desc_tag, Tag) else ""
        )

        price_range = ""
        for p in card.find_all("p"):
            text = p.get_text(" ", strip=True)
            if text.startswith("Charges:"):
                price_range = text.replace("Charges:", "", 1).strip()
                break

        services.append({
            "title": title,
            "short_description": short_description,
            "price_range": price_range
        })

    return services

def _parse_list(ul: Tag) -> list[dict]:
    items = []

    for li in ul.find_all("li", recursive=False):
        li = BeautifulSoup(str(li), "html.parser").li
        if not isinstance(li, Tag):
            continue

        nested = li.find("ul")
        if isinstance(nested, Tag):
            nested.extract()

        title_tag = li.find("b")
        title = title_tag.get_text(strip=True).rstrip(":") if isinstance(title_tag, Tag) else ""

        text = li.get_text(" ", strip=True)
        description = re.sub(
            rf"^{re.escape(title)}\s*:\s*",
            "",
            text,
            count=1
        ).strip()

        items.append({"title": title, "description": description})

    return items

def scrape_services_page(soup: BeautifulSoup) -> tuple[list[dict], list[dict]]:
    outer_lists = soup.find_all(
        "ul",
        attrs={"style": lambda s: bool(s) and "list-style-type:circle" in s}
    )

    if len(outer_lists) < 2:
        raise ValueError(
            f"Expected 2 circle-bulleted lists on services.aspx (services + why-choose-us), "
            f"found {len(outer_lists)}. Site structure may have changed — check selectors."
        )

    services = _parse_list(outer_lists[0])
    why_choose_us = _parse_list(outer_lists[1])
    return services, why_choose_us

def scrape_about(soup: BeautifulSoup) -> list[dict]:
    about_sections = []

    for section in soup.find_all("section"):
        heading = section.find(["h1", "h2"])
        if not isinstance(heading, Tag):
            continue

        title = heading.get_text(strip=True)

        paragraphs = [
            " ".join(p.get_text(" ", strip=True).split())
            for p in section.find_all("p")
        ]
        description = " ".join(paragraphs).strip()

        if description:
            about_sections.append({"section": title, "description": description})

    return about_sections

def scrape_home_projects_and_testimonials(
    soup: BeautifulSoup,
) -> tuple[list[dict], list[dict]]:
    projects = []
    testimonials = []

    table = soup.find(
        "table",
        class_=lambda c: bool(c) and all(x in c for x in ["table", "table-bordered"])
    )

    if isinstance(table, Tag):
        tbody = table.find("tbody")
        if isinstance(tbody, Tag):
            for row in tbody.find_all("tr"):
                cols = row.find_all("td")
                if len(cols) != 5:
                    continue

                link = cols[4].find("a")

                projects.append({
                    "sl_no": cols[0].get_text(strip=True),
                    "client_name": cols[1].get_text(" ", strip=True),
                    "project_name": cols[2].get_text(" ", strip=True),
                    "description": " ".join(cols[3].get_text(" ", strip=True).split()),
                    "link": link["href"] if isinstance(link, Tag) and link.has_attr("href") else ""
                })

    for item in soup.find_all("div", class_="row item"):
        classes = item.get_attribute_list("class", [])
        if "bx-clone" in classes:
            continue

        quote = item.find("blockquote")
        author = item.find("div", class_="testimonial-author")

        if not isinstance(quote, Tag) or not isinstance(author, Tag):
            continue

        quote_p = quote.find("p")
        name_tag = author.find("h4")
        role_tag = author.find("p")

        testimonials.append({
            "quote": " ".join(quote_p.get_text(" ", strip=True).split()) if isinstance(quote_p, Tag) else "",
            "name": name_tag.get_text(strip=True) if isinstance(name_tag, Tag) else "",
            "role": role_tag.get_text(" ", strip=True) if isinstance(role_tag, Tag) else ""
        })

    return projects, testimonials

def normalize_title(title: str) -> str:
    title = title.lower().strip()
    title = re.sub(r"[^\w\s]", " ", title)
    stop_words = {
        "services", "service", "solutions", "solution",
        "program", "programs", "internship", "internships",
    }
    words = [w for w in title.split() if w not in stop_words]
    return " ".join(words)

def merge_services(home_services: list[dict], services_page: list[dict]) -> list[dict]:
    home_lookup = {
        normalize_title(service["title"]): service
        for service in home_services
    }

    merged = []
    for service in services_page:
        item = service.copy()
        match = home_lookup.get(normalize_title(service["title"]))

        if match:
            item["price_range"] = match["price_range"]
            item["has_pricing"] = True
        else:
            item["price_range"] = None
            item["has_pricing"] = False

        merged.append(item)

    return merged

def build_knowledge_base() -> list[dict]:
    home_soup = fetch_soup("home.aspx")
    services_soup = fetch_soup("services.aspx")
    about_soup = fetch_soup("about.aspx")

    home_services = scrape_home_services(home_soup)
    services_page, why_choose_us = scrape_services_page(services_soup)
    about_sections = scrape_about(about_soup)
    projects, testimonials = scrape_home_projects_and_testimonials(home_soup)
    merged_services = merge_services(home_services, services_page)

    records = []

    for service in merged_services:
        records.append({
            "type": "service",
            "title": service["title"],
            "description": service["description"],
            "price_range": service.get("price_range"),
            "has_pricing": service["has_pricing"],
            "url": BASE_URL + "services.aspx",
        })

    for item in why_choose_us:
        records.append({
            "type": "why_choose_us",
            "title": item["title"],
            "description": item["description"],
        })

    for section in about_sections:
        records.append({
            "type": "about",
            "section": section["section"],
            "description": section["description"],
        })

    for project in projects:
        records.append({
            "type": "project",
            "client": project["client_name"],
            "project_name": project["project_name"],
            "description": project["description"],
            "link": project["link"],
        })

    for testimonial in testimonials:
        records.append({
            "type": "testimonial",
            "quote": testimonial["quote"],
            "author": testimonial["name"],
            "role": testimonial["role"],
        })

    return records

def save_knowledge_base(records: list[dict], path: str = "knowledge_base.json"):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(records, f, indent=2, ensure_ascii=False)

if __name__ == "__main__":
    kb = build_knowledge_base()
    save_knowledge_base(kb)
    print(f"Saved {len(kb)} records.")