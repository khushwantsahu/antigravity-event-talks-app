from flask import Flask, render_template, jsonify, request
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
import time

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache for release notes
cache = {
    'data': None,
    'last_updated': 0
}
CACHE_TTL = 300  # 5 minutes cache

def parse_entry_content(html_content):
    soup = BeautifulSoup(html_content, 'html.parser')
    items = []
    
    current_type = None
    current_elements = []
    
    for element in soup.contents:
        if element.name in ['h3', 'h4', 'h2']:
            if current_elements or current_type:
                desc_html = "".join(str(e) for e in current_elements).strip()
                desc_text = BeautifulSoup(desc_html, 'html.parser').get_text(separator=' ').strip()
                desc_text = " ".join(desc_text.split())
                if desc_html:
                    items.append({
                        'type': current_type or 'Update',
                        'html': desc_html,
                        'text': desc_text
                    })
                current_elements = []
            current_type = element.get_text().strip()
        else:
            current_elements.append(element)
            
    if current_elements or current_type:
        desc_html = "".join(str(e) for e in current_elements).strip()
        desc_text = BeautifulSoup(desc_html, 'html.parser').get_text(separator=' ').strip()
        desc_text = " ".join(desc_text.split())
        if desc_html:
            items.append({
                'type': current_type or 'Update',
                'html': desc_html,
                'text': desc_text
            })
            
    if not items and html_content.strip():
        items.append({
            'type': 'Update',
            'html': html_content,
            'text': " ".join(soup.get_text(separator=' ').split())
        })
        
    return items

def get_release_notes():
    response = requests.get(FEED_URL, headers={'User-Agent': 'Mozilla/5.0'})
    response.raise_for_status()
    
    # Parse XML
    root = ET.fromstring(response.content)
    namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry_el in root.findall('atom:entry', namespaces):
        title = entry_el.find('atom:title', namespaces)
        title_text = title.text if title is not None else 'Unknown Date'
        
        entry_id = entry_el.find('atom:id', namespaces)
        entry_id_text = entry_id.text if entry_id is not None else ''
        
        updated = entry_el.find('atom:updated', namespaces)
        updated_text = updated.text if updated is not None else ''
        
        link = entry_el.find('atom:link[@rel="alternate"]', namespaces)
        if link is None:
            link = entry_el.find('atom:link', namespaces)
        link_href = link.attrib.get('href', '') if link is not None else ''
        
        content = entry_el.find('atom:content', namespaces)
        content_html = content.text if content is not None else ''
        
        # Parse content html into separate items
        items = parse_entry_content(content_html)
        
        entries.append({
            'date': title_text,
            'id': entry_id_text,
            'updated': updated_text,
            'link': link_href,
            'items': items
        })
        
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def api_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if force_refresh or cache['data'] is None or (now - cache['last_updated'] > CACHE_TTL):
        try:
            data = get_release_notes()
            cache['data'] = data
            cache['last_updated'] = now
            return jsonify({
                'status': 'success',
                'source': 'fresh',
                'timestamp': now,
                'data': data
            })
        except Exception as e:
            if cache['data'] is not None:
                return jsonify({
                    'status': 'error_fallback',
                    'message': str(e),
                    'source': 'cache',
                    'timestamp': cache['last_updated'],
                    'data': cache['data']
                })
            return jsonify({
                'status': 'error',
                'message': str(e)
            }), 500
            
    return jsonify({
        'status': 'success',
        'source': 'cache',
        'timestamp': cache['last_updated'],
        'data': cache['data']
    })

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
