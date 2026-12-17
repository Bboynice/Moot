from flask import Flask, render_template, jsonify, request, redirect, url_for, session, flash, abort
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime, timedelta
import sqlite3
import time
import re
import os


app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY') or 'moot-local-dev-secret-key'
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(hours=3)

@app.route("/")
def home():   
  q = request.args.get('q', '').strip()
  db = get_db_connection()

  if q:
    raw_topics = db.execute('''
      SELECT topic.topicID, topic.topicName, topic.creationTime, user.userName,
        COUNT(claim.claimID) as claim_count
      FROM topic
      JOIN user ON topic.postingUser = user.userID
      LEFT JOIN claim ON topic.topicID = claim.topic
      WHERE topic.topicName LIKE ?
      GROUP BY topic.topicID
      ORDER BY topic.updateTime DESC
      LIMIT 12
    ''', (f'%{q}%',)).fetchall()
  else:
    raw_topics = db.execute('''
      SELECT topic.topicID, topic.topicName, topic.creationTime, user.userName,
        COUNT(claim.claimID) as claim_count
      FROM topic
      JOIN user ON topic.postingUser = user.userID
      LEFT JOIN claim ON topic.topicID = claim.topic
      GROUP BY topic.topicID
      ORDER BY topic.updateTime DESC
      LIMIT 12
    ''').fetchall()
  db.close()

  topics = []

  for row in raw_topics:
    topic = dict(row)
    count = topic['claim_count']
    topic['formatted_date'] = format_date(topic['creationTime'])

    if count == 1:
      topic['claim_text'] = "1 claim"
    else:
      topic['claim_text'] = f"{count} claims"

    topics.append(topic)

  return render_template("pages/index.html", topics=topics, q=q)


@app.route("/login", methods=['POST'])
def get_login_page():   
  if request.is_json:
    data = request.get_json()
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''
    is_ajax = True
  else:
    username = request.form.get('username', '').strip()
    password = request.form.get('password', '')
    is_ajax = False

  if not username or not password:
    if is_ajax:
      return jsonify({'success': False, 'error': 'Username and password are required.'}), 400
    flash('Username and password are required.', 'error')
    return redirect(url_for('home'))

  db = get_db_connection()

  user = db.execute('SELECT * FROM user WHERE userName = ?', (username,)).fetchone()

  if user:
    stored_hash = bytes(user['passwordHash']).decode('utf-8')

    if check_password_hash(stored_hash, password):
      now = int(time.time())

      db.execute('UPDATE user SET lastVisit = ? WHERE userID = ?', (now, user['userID']))
      db.commit()
      db.close()

      session.permanent = True
      session['user_id'] = user['userID']
      session['username'] = user['userName']

      if is_ajax:
        return jsonify({'success': True, 'username': user['userName']})

      flash(f'Welcome back, {user["userName"]}!', 'success')
      return redirect(url_for('home'))

  db.close()
  if is_ajax:
    return jsonify({'success': False, 'error': 'Invalid details!'}), 401

  flash('Invalid details, please try again!', 'error')
  return redirect(url_for('home'))

      
    

@app.route("/register", methods=['POST'])
def get_register_page():   
  if request.is_json:
    data = request.get_json()
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''
    is_ajax = True
  else:
    username = request.form.get('username', '').strip()
    password = request.form.get('password', '')
    is_ajax = False

  min_username_length = 3
  max_username_length = 15

  min_password_length = 6
  max_password_length = 30

  if not(min_username_length <= len(username) <= max_username_length):
    message = f'Username must be between {min_username_length} and {max_username_length} characters.'
    if is_ajax:
      return jsonify({'success': False, 'error': message}), 400
    flash(message, 'error')
    return redirect(url_for('home'))

  if not(min_password_length <= len(password) <= max_password_length):
    message = f'Password must be between {min_password_length} and {max_password_length} characters.'
    if is_ajax:
      return jsonify({'success': False, 'error': message}), 400
    flash(message, 'error')
    return redirect(url_for('home'))
  if not re.fullmatch(r'[A-Za-z0-9_]+', username):
    message = 'Username must only contain letters, numbers and _!'
    if is_ajax:
      return jsonify({'success': False, 'error': message}), 400
    flash(message, 'error')
    return redirect(url_for('home'))

  db = get_db_connection()

  existing_user = db.execute(
    'SELECT userID FROM user WHERE userName = ?',(username,)
  ).fetchone()

  if existing_user:
    db.close()
    if is_ajax:
      return jsonify({'success': False, 'error': 'Username already exists.'}), 400
    flash('Username already exists.', 'error')
    return redirect(url_for('home'))


  password_hash_str = generate_password_hash(password)
  password_hash_bytes = password_hash_str.encode('utf-8')

  now = int(time.time())

  try:
    cursor = db.execute('''
      INSERT INTO user (userName, passwordHash, isAdmin, creationTime, lastVisit)
      VALUES (?, ?, ?, ?, ?)
    ''', (username, password_hash_bytes, 0, now, now))

    db.commit()
    user_id = cursor.lastrowid
  except Exception as e:
    db.close()
    if is_ajax:
      return jsonify({'success': False, 'error': 'Database error.'}), 500
    flash('Registration failed.', 'error')
    return redirect(url_for('home'))
  db.close()

  session.permanent = True
  session['user_id'] = user_id
  session['username'] = username


  if is_ajax:
    return jsonify({'success': True, 'username': username})
  flash('Account created.', 'success')
  return redirect(url_for('home'))


@app.route("/logout", methods=['POST'])
def logout(): 
  session.clear()

  if request.is_json:
    return jsonify({'success': True})

  flash('You have been logged out.', 'success')
  return redirect(url_for('home'))



@app.route('/topic/create', methods=['POST'])
def create_topic():

  topic_name = ((request.get_json(silent=True) or {}).get('topic_name') or '').strip()

  if not topic_name:
    return jsonify({'success': False, 'error': 'Topic name cant be empty!'}), 400
  
  if len(topic_name) > 100:
    return jsonify({'success': False, 'error': 'Topic must be less than 100 characters!'}), 400

  user_id = session.get('user_id')
  if not user_id:
    return jsonify({'success': False, 'error': 'You must be logged in to post a topic!'}), 401

  now = int(time.time())

  db = get_db_connection()
  cursor = db.execute('''
  INSERT INTO topic (topicName, postingUser, creationTime, updateTime)
  VALUES (?, ?, ?, ?)
  ''', (topic_name, user_id, now, now))

  db.commit()
  db.close()

  return jsonify({'success': True, 'topic': {
    'topicID': cursor.lastrowid,
    'topicName': topic_name,
    'userName': session['username'],
    'formatted_date': format_date(now),
    'claim_text': '0 claims'
  }})

@app.route('/api/topics')
def get_more_topics():
  offset = request.args.get('offset', default=12, type=int)
  q = request.args.get('q', '').strip()

  db = get_db_connection()
  if q:
    topics = db.execute('''
      SELECT topic.topicID, topic.topicName, topic.creationTime, user.userName,
        COUNT(claim.claimID) as claim_count
      FROM topic
      JOIN user ON topic.postingUser = user.userID
      LEFT JOIN claim ON topic.topicID = claim.topic
      WHERE topic.topicName LIKE ?
      GROUP BY topic.topicID
      ORDER BY topic.updateTime DESC
      LIMIT 12 OFFSET ?
    ''', (f'%{q}%', offset)).fetchall()
  else:
    topics = db.execute('''
      SELECT topic.topicID, topic.topicName, topic.creationTime, user.userName,
        COUNT(claim.claimID) as claim_count
      FROM topic
      JOIN user ON topic.postingUser = user.userID
      LEFT JOIN claim ON topic.topicID = claim.topic
      GROUP BY topic.topicID
      ORDER BY topic.updateTime DESC
      LIMIT 12 OFFSET ?
    ''', (offset,)).fetchall()

  db.close()

  topics_list = []
  for row in topics:
    topic = dict(row)
    count = topic['claim_count']
    topic['formatted_date'] = format_date(topic['creationTime'])
    if count == 1:
      topic['claim_text'] = "1 claim"
    else:
      topic['claim_text'] = f"{count} claims"

    topics_list.append(topic)
    
  return jsonify({'success': True, 'topics': topics_list})

@app.route("/about")
def get_about_page():   
    return render_template("pages/about.html")
    
@app.route("/claim/<int:claim_id>")
def get_claim_page(claim_id):   
  db = get_db_connection()

  claim = db.execute('''
    SELECT c.claimID, c.text, c.creationTime, c.updateTime, u.userName, t.topicID, t.topicName
    FROM claim c
    JOIN user u ON c.postingUser = u.userID
    JOIN topic t ON c.topic = t.topicID
    WHERE c.claimID = ?
  ''', (claim_id,)).fetchone()

  if claim is None:
    db.close()
    abort(404)

  

  base_replies = db.execute('''
    WITH RECURSIVE descendants(rootID, replyID) AS (
      SELECT rtr.parent, rtr.reply
      FROM replyToReply rtr
      JOIN replyToClaim rtc ON rtc.reply = rtr.parent
      WHERE rtc.claim = ?
      UNION
      SELECT d.rootID, rtr.reply
      FROM replyToReply rtr
      JOIN descendants d ON rtr.parent = d.replyID
    )
    SELECT rt.replyTextID, rt.text, rt.creationTime, u.userName, type.claimReplyType,
      COALESCE(counts.reply_count, 0) AS reply_count
    FROM replyToClaim rtc
    JOIN replyText rt ON rtc.reply = rt.replyTextID
    JOIN user u ON rt.postingUser = u.userID
    JOIN replyToClaimType type ON rtc.replyToClaimRelType = type.claimReplyTypeID
    LEFT JOIN (
      SELECT rootID, COUNT(*) AS reply_count FROM descendants GROUP BY rootID
    ) counts ON counts.rootID = rt.replyTextID
    WHERE rtc.claim = ?
    ORDER BY rt.creationTime ASC
  ''', (claim_id, claim_id)).fetchall()


  related_claims = get_related_claims(db, [claim_id])[claim_id]
  db.close()
  return render_template("pages/claim.html", claim=claim, replies=base_replies, related_claims=related_claims)



@app.route("/topic/<int:topic_id>")
def get_topic_page(topic_id):   
  db = get_db_connection()

  topic = db.execute('''
    SELECT topic.topicID, topic.topicName, topic.creationTime, user.userName
    FROM topic
    JOIN user ON topic.postingUser = user.userID
    WHERE topic.topicID = ?
  ''', (topic_id,)).fetchone()

  if topic is None:
    db.close()
    abort(404)

  


  raw_claims = db.execute('''
    SELECT claim.claimID, claim.text, claim.creationTime, claim.updateTime, user.userName
    FROM claim
    JOIN user ON claim.postingUser = user.userID
    WHERE claim.topic = ?
    ORDER BY claim.updateTime DESC
    LIMIT 5
  ''', (topic_id,)).fetchall()

  claims_list = []

  related = get_related_claims(db, [row['claimID'] for row in raw_claims])

  for raw in raw_claims:
    claim = dict(raw)
    claim['related_claims'] = related[claim['claimID']]
    claims_list.append(claim)

  all_claims = db.execute('''
  SELECT claimID, text
  FROM claim
  WHERE topic = ?
  ORDER BY updateTime DESC
''', (topic_id,)).fetchall()
  
  claims_relationships = db.execute('''
    SELECT a.claimID AS firstID, a.text AS firstText, b.claimID AS secondID, b.text AS secondText, type.claimRelType
    FROM claimToClaim c2c
    JOIN claim a ON c2c.first = a.claimID
    JOIN claim b ON c2c.second = b.claimID
    JOIN claimToClaimType type ON c2c.claimRelType = type.claimRelTypeID
    WHERE a.topic = ? AND b.topic = ?
    ORDER BY type.claimRelType
  ''', (topic_id, topic_id)).fetchall()
  db.close()

  return render_template("pages/topic.html", topic=topic, claims=claims_list, all_claims=all_claims, relationships=claims_relationships)

@app.route('/api/claims')
def get_more_claims():
  topic_id = request.args.get('topic_id', type=int)
  offset = request.args.get('offset', default=5, type=int)
  db = get_db_connection()

  raw_claims = db.execute('''
    SELECT claim.claimID, claim.text, claim.creationTime, claim.updateTime, user.userName
    FROM claim
    JOIN user ON claim.postingUser = user.userID
    WHERE claim.topic = ?
    ORDER BY claim.updateTime DESC
    LIMIT 5 OFFSET ?
  ''', (topic_id, offset)).fetchall()

  claims_list = []

  related = get_related_claims(db, [row['claimID'] for row in raw_claims])
  for raw in raw_claims:
    claim = dict(raw)
    claim['formatted_date'] = format_date(claim['creationTime'])
    claim['related_claims'] = related[claim['claimID']]
    for rel in claim['related_claims']:
      rel['formatted_date'] = format_date(rel['creationTime'])
    claims_list.append(claim)

  db.close()
  return jsonify({'success': True, 'claims': claims_list})

@app.route('/claim/create', methods=['POST'])
def create_claim():

  claim_text = request.form.get('claim_text', '').strip()
  topic_id = request.form.get('topic_id', type=int)

  target_claim_ids = request.form.getlist('target_claim_ids')
  rel_types = request.form.getlist('rel_types')

  if not claim_text or not topic_id: 
    flash('Failed to create claim!', 'error')
    return redirect(url_for('get_topic_page', topic_id=topic_id) if topic_id else url_for('home'))
  
  if len(claim_text) > 500:
    flash('Claim must be less than 500 characters!', 'error')
    return redirect(url_for('get_topic_page', topic_id=topic_id))


  user_id = session.get('user_id')
  if not user_id:
    if request.is_json:
      return jsonify({'success': False, 'error': 'You must be logged in to post your claim!'}), 401
    flash('You must be logged in to post your claim!', 'error')
    return redirect(url_for('get_topic_page', topic_id=topic_id))
  now = int(time.time())

  db = get_db_connection()
  try:
    cursor = db.execute('''
    INSERT INTO claim (text, topic, postingUser, creationTime, updateTime)
    VALUES (?, ?, ?, ?, ?)
    ''', (claim_text, topic_id, user_id, now, now))

    new_claim_id = cursor.lastrowid

    db.execute('UPDATE topic SET updateTime = ? WHERE topicID = ?', (now, topic_id))

    seen_targets = set()
    for target_id_str, rel_type in zip(target_claim_ids, rel_types):
      if not target_id_str.isdigit() or not rel_type:
        continue
      target_id = int(target_id_str)
      if target_id in seen_targets:
        continue
      seen_targets.add(target_id)

      target_row = db.execute('SELECT topic FROM claim WHERE claimID = ? ', (target_id,)).fetchone()
      if target_row is None or target_row['topic'] != topic_id:
        continue


      rel_type_row = db.execute('''
        SELECT claimRelTypeID FROM claimToClaimType WHERE claimRelType = ? 
      ''', (rel_type.strip(),)).fetchone()

      if rel_type_row:
        db.execute('''
          INSERT INTO claimToClaim (first, second, claimRelType)
          VALUES (?, ?, ?)
        ''', (target_id, new_claim_id, rel_type_row['claimRelTypeID']))
    db.commit()
  except sqlite3.IntegrityError:
    db.rollback()
    db.close()
    flash('The topic or claim doesnt exist.', 'error')
    return redirect(url_for('home'))

  db.close()

  flash(f'Claim "{claim_text}" created!', 'success')
  return redirect(url_for('get_topic_page', topic_id=topic_id))

  


@app.errorhandler(404)
def page_not_found(e):
    return render_template("pages/404.html"), 404

def get_db_connection():
  db = sqlite3.connect('db.sqlite')
  db.row_factory = sqlite3.Row
  db.execute('''PRAGMA foreign_keys = ON''') #SQLite turns foreign keys off for each new connection; the schema needs them on
  return db
def get_related_claims(db, claim_ids):
  if not claim_ids:
    return {}
  marks = ', '.join('?' * len(claim_ids))
  rows = db.execute(f'''
    SELECT c2c.first AS ownerID, c.claimID, c.text, u.userName, c.creationTime, type.claimRelType
    FROM claimToClaim c2c
    JOIN claim c ON c2c.second = c.claimID
    JOIN user u ON c.postingUser = u.userID
    JOIN claimToClaimType type ON c2c.claimRelType = type.claimRelTypeID
    WHERE c2c.first IN ({marks})
    UNION
    SELECT c2c.second AS ownerID, c.claimID, c.text, u.userName, c.creationTime, type.claimRelType
    FROM claimToClaim c2c
    JOIN claim c ON c2c.first = c.claimID
    JOIN user u ON c.postingUser = u.userID
    JOIN claimToClaimType type ON c2c.claimRelType = type.claimRelTypeID
    WHERE c2c.second IN ({marks})
  ''', (*claim_ids, *claim_ids)).fetchall()
  related = {claim_id: [] for claim_id in claim_ids}
  for row in rows:
    related[row['ownerID']].append(dict(row))
  return related

@app.template_filter('format_date')
def format_date(timestamp):
  return datetime.fromtimestamp(timestamp).strftime('%d.%m.%Y %H:%M')



@app.route('/api/reply/create', methods=['POST'])
def create_reply():
  user_id = session.get('user_id')
  if not user_id:
    return jsonify({'success': False, 'error': 'You must be logged in to post a reply!'}), 401
  
  if request.is_json:
    data = request.get_json()
    claim_id = data.get('claim_id')
    parent_reply_id = data.get('parent_reply_id')
    text = (data.get('text') or '').strip()
    rel_type = (data.get('relation_type') or '').strip()
    is_ajax = True
  else:
    claim_id = request.form.get('claim_id', type=int)
    parent_reply_id = request.form.get('parent_reply_id', type=int)
    text = request.form.get('text', '').strip()
    rel_type = request.form.get('relation_type', '').strip()
    is_ajax = False
    
  if not text or not rel_type or not claim_id:
    return jsonify({'success': False, 'error': 'Missing required fields'}), 400
  
  if len(text) > 1000:
    return jsonify({'success': False, 'error': 'Reply must be less than 1000 characters!'}), 400

 
  now = int(time.time())

  db = get_db_connection()
  try:
    parent_reply_id = int(parent_reply_id) if parent_reply_id else None
  except (TypeError, ValueError):
    db.close()
    return jsonify({'success': False, 'error': 'Invalid reply!'}), 400

  if parent_reply_id:
    type_row = db.execute('SELECT replyReplyTypeID AS id FROM replyToReplyType WHERE replyReplyType = ?', (rel_type,)).fetchone()
  else:
    type_row = db.execute('SELECT claimReplyTypeID AS id FROM replyToClaimType WHERE claimReplyType = ?', (rel_type,)).fetchone()
  if type_row is None:
    db.close()
    return jsonify({'success': False, 'error': 'Invalid reply!'}), 400

  if parent_reply_id:
    belong = db.execute('''
      WITH RECURSIVE childs(id) AS(
        SELECT ?
        UNION
        SELECT replyToReply.parent FROM replyToReply JOIN childs ON replyToReply.reply = childs.id 
      )
      SELECT 1 FROM replyToClaim WHERE claim = ? AND reply IN (SELECT id FROM childs)
    ''', (parent_reply_id, claim_id)).fetchone()
    if belong is None:
      db.close()
      return jsonify({'success': False, 'error': 'Reply doesnt belong to the claim!'}), 400
  
  try:
    cursor = db.execute('INSERT INTO replyText (postingUser, creationTime, text) VALUES (?, ?, ?)', (user_id, now, text))
    new_reply_id = cursor.lastrowid
    if parent_reply_id:
      db.execute('INSERT INTO replyToReply (reply, parent, replyToReplyRelType) VALUES (?, ?, ?)', (new_reply_id, parent_reply_id, type_row['id']))
    else:
      db.execute('INSERT INTO replyToClaim (reply, claim, replyToClaimRelType) VALUES (?, ?, ?)', (new_reply_id, claim_id, type_row['id']))
    db.execute('UPDATE claim SET updateTime = ? WHERE claimID = ?', (now, claim_id))
    db.execute('UPDATE topic SET updateTime = ? WHERE topicID = (SELECT topic FROM claim WHERE claimID = ?)', (now, claim_id))
    db.commit()
  except sqlite3.IntegrityError:
    db.rollback()
    db.close()
    return jsonify({'success': False, 'error': 'The claim does not exist!'}), 400
  
  db.close()
  if is_ajax:
    return jsonify({'success': True, 'reply_id': new_reply_id})
  flash(f'Reply "{text}" created!', 'success')
  return redirect(url_for('get_claim_page', claim_id=claim_id))


@app.route('/api/thread/<int:claim_id>')
def get_full_thread(claim_id):
  db = get_db_connection()
  main_claim_raw = db.execute('''
  SELECT claim.text, claim.creationTime, user.userName as author
  FROM claim 
  JOIN user ON claim.postingUser = user.userID
  WHERE claim.claimID = ?
  ''', (claim_id,)).fetchone()

  if main_claim_raw is None:
    db.close()
    return jsonify({'success': False, 'error': 'Claim not found'}), 404   

  main_claim = dict(main_claim_raw) 
  main_claim['date'] = format_date(main_claim['creationTime'])
  main_claim.pop('creationTime', None)

  direct_replies = db.execute('''
    SELECT 
      rt.replyTextID as id, 
      rt.text,
      u.username as author,
      rt.creationTime, 
      type.claimReplyType as relation_type
    FROM replyToClaim rtc
    JOIN replyText rt ON rtc.reply = rt.replyTextID
    JOIN user u ON rt.postingUser = u.userID
    JOIN replyToClaimType type ON rtc.replyToClaimRelType = type.claimReplyTypeID
    WHERE rtc.claim = ?
    ORDER BY rt.creationTime ASC
  ''', (claim_id,)).fetchall()

  nested_replies = db.execute('''
    WITH RECURSIVE thread_replies(replyID) AS(
      SELECT rtc.reply
      FROM replyToClaim rtc
      WHERE rtc.claim = ?

      UNION

      SELECT rtr.reply
      FROM replyToReply rtr
      JOIN thread_replies tr ON rtr.parent = tr.replyID
    )
    SELECT 
      rt.replyTextID as id, 
      rt.text,
      u.username as author,
      rt.creationTime, 
      type.replyReplyType as relation_type,
      rtr.parent as parent_id
    FROM thread_replies tr
    JOIN replyToReply rtr ON tr.replyID = rtr.reply
    JOIN replyText rt ON rtr.reply = rt.replyTextID
    JOIN user u ON rt.postingUser = u.userID
    JOIN replyToReplyType type ON rtr.replyToReplyRelType = type.replyReplyTypeID
  ''', (claim_id,)).fetchall()

  db.close()

  all_raw_replies = list(direct_replies) + list(nested_replies)
  seen_ids = set()
  formatted_replies = []

  for r in all_raw_replies:
    r_dict = dict(r)
    if r_dict['id'] not in seen_ids:
      seen_ids.add(r_dict['id'])
      r_dict['date'] = format_date(r_dict['creationTime'])
      r_dict.pop('creationTime', None)
      formatted_replies.append(r_dict)

  return jsonify({
  'success': True,
  'main_claim': main_claim,
  'replies': formatted_replies
  })

@app.route("/profile")
def get_profile_page():   
  user_id = session.get('user_id')
  if not user_id:
    flash('Please log in to view a profile page.', 'error')
    return redirect(url_for('home'))
  db = get_db_connection()

  user = db.execute('''
    SELECT userID, userName, isAdmin, creationTime, lastVisit
    FROM user WHERE userID = ?
  ''', (user_id,)).fetchone()

  user_topics = db.execute('''
    SELECT t.topicID, t.topicName, t.creationTime, COUNT(c.claimID) as claim_count
    FROM topic t
    LEFT JOIN claim c ON t.topicID = c.topic
    WHERE t.postingUser = ?
    GROUP BY t.topicID
    ORDER BY t.creationTime DESC
  ''', (user_id,)).fetchall()

  user_claims = db.execute('''
    WITH RECURSIVE claim_replies(replyID, rootClaimID) AS(
      SELECT rtc.reply, rtc.claim
      FROM replyToClaim rtc
      UNION ALL
      SELECT rtr.reply, cr.rootClaimID
      FROM replyToReply rtr
      JOIN claim_replies cr ON rtr.parent = cr.replyID
    )

    SELECT c.claimID, c.text, c.creationTime, t.topicID, t.topicName,
      COUNT(cr.replyID) as replies_count
    FROM claim c
    JOIN topic t ON c.topic = t.topicID
    LEFT JOIN claim_replies cr ON c.claimID = cr.rootClaimID
    WHERE c.postingUser = ?
    GROUP BY c.claimID
    ORDER BY c.creationTime DESC
  ''', (user_id,)).fetchall()

  user_replies = db.execute('''
    WITH RECURSIVE reply_chain(replyID, rootClaimID) AS (
      SELECT rtc.reply, rtc.claim
      FROM replyToClaim rtc
      UNION ALL
      SELECT rtr.reply, rc.rootClaimID
      FROM replyToReply rtr
      JOIN reply_chain rc ON rtr.parent = rc.replyID
    )
    SELECT rt.replyTextID, rt.text, rt.creationTime, rc.rootClaimID as claimID, c.text as claimText
    FROM replyText rt
    JOIN reply_chain rc ON rt.replyTextID = rc.replyID
    JOIN claim c on rc.rootClaimID = c.claimID
    WHERE rt.postingUser = ?
    ORDER BY rt.creationTime DESC
    LIMIT 50 
  ''', (user_id,)).fetchall()

  db.close()

  return render_template("pages/profile.html", user=user, topics=user_topics, claims=user_claims, replies=user_replies)
