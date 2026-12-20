function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function getProfile(req, res) {
  res.status(200).json({
    success: true,
    message: "Profile retrieved successfully.",
    data: { user: publicUser(req.user) },
  });
}

async function updateProfile(req, res, next) {
  try {
    if (req.body.name) {
      req.user.name = req.body.name.trim();
    }

    await req.user.save();
    res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: { user: publicUser(req.user) },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getProfile, updateProfile };
